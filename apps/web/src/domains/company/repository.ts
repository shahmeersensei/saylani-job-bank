import 'server-only';
import { schema, type GeoPoint } from '@jobbank/db';
import {
  OPEN_VERIFICATION_STATES,
  type CompanyLocationKind,
  type CompanySizeBand,
  type CompanyStatus,
  type VerificationEvent,
  type LegalStructure,
  type VerificationState,
} from '@jobbank/shared';
import { and, asc, desc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { getBranchContact, type BranchContact } from '@/domains/branch';
import {
  assertActiveMasterData,
  getSetting,
  getWorkingCalendar,
  pktDate,
  slaDueDate,
} from '@/domains/settings';
import type { RequestContext } from '@/domains/shared/audit';
import { NotFoundError, ValidationError } from '@/domains/shared/errors';
import type { Actor } from '@/domains/shared/scope';
import { type DbExecutor, type Transaction } from '@/lib/db';
import { companyEditability, slaStatus, type CompanyEditability, type SlaStatus } from './rules';

export type SignedIn = RequestContext & { actor: Actor };

export const c = schema.companies;
export const members = schema.companyMembers;
export const contacts = schema.companyContacts;
export const locs = schema.companyLocations;
export const ver = schema.companyVerifications;
export const hist = schema.verificationHistory;

export type CompanyRow = typeof c.$inferSelect;
export type VerificationRow = typeof ver.$inferSelect;

// ─── Views ─────────────────────────────────────────────────────────────

export interface CompanyLocationView {
  id: string;
  kind: CompanyLocationKind;
  label: string;
  addressLine: string;
  cityCode: string;
  areaCode: string | null;
  location: GeoPoint;
}

export interface CompanyContactView {
  name: string;
  designation: string | null;
  /** E.164. */
  phone: string;
  email: string | null;
  isPrimary: boolean;
}

export interface VerificationSummary {
  id: string;
  round: number;
  state: VerificationState;
  /** Verifier the round is currently claimed by, if any (audit 2026-11-10, H9). */
  assignedVerifierId: string | null;
  submittedAt: string;
  clockStartedAt: string;
  /** Pakistan calendar date the verifier should decide by. */
  slaDueOn: string;
  sla: SlaStatus;
  infoRequest: string | null;
  infoRequestedAt: string | null;
  employerNote: string | null;
  decidedAt: string | null;
  rejectionReasonCode: string | null;
  decisionNote: string | null;
}

export interface CompanyView {
  id: string;
  status: CompanyStatus;
  branch: BranchContact | null;
  details: {
    legalName: string;
    tradeName: string | null;
    legalStructure: LegalStructure;
    ntn: string | null;
    registrationNo: string | null;
    industryCode: string;
    sizeBand: CompanySizeBand;
    website: string | null;
    description: string | null;
  };
  contacts: CompanyContactView[];
  headOffice: CompanyLocationView | null;
  sites: CompanyLocationView[];
  /** What still blocks (re)submission, in plain words (empty = ready). */
  missing: string[];
  /** Latest verification round (open or decided). */
  verification: VerificationSummary | null;
  editable: CompanyEditability;
  verifiedAt: string | null;
  /** When the first-counter paper form was verified and signed (null until then). */
  registrationVerifiedSignedAt: string | null;
  /** Who recorded the verified & signed mark (user id, null until then). */
  registrationVerifiedSignedBy: string | null;
  createdAt: string;
}

// ─── Loading ───────────────────────────────────────────────────────────

export async function loadCompany(
  executor: DbExecutor,
  companyId: string,
  options: { forUpdate?: boolean } = {},
): Promise<CompanyRow> {
  const query = executor.select().from(c).where(eq(c.id, companyId));
  const [row] = options.forUpdate ? await query.for('update') : await query;
  if (!row) throw new NotFoundError('Company', companyId);
  return row;
}

/**
 * M18 "proof something changed": anything the employer edited after
 * the verifier's info request. `updated_at` is kept honest by a DB trigger
 * (migration 0012) on companies and company_locations, so an edit bumps
 * it; contacts carry only createdAt and are deleted + re-inserted on every
 * save, so a fresh row proves a change.
 */
export async function changedSinceInfoRequest(
  executor: DbExecutor,
  companyId: string,
  infoRequestedAt: Date | null,
): Promise<boolean> {
  if (!infoRequestedAt) return false;
  const [company, location, contact] = await Promise.all([
    executor
      .select({ id: c.id })
      .from(c)
      .where(and(eq(c.id, companyId), gt(c.updatedAt, infoRequestedAt)))
      .limit(1),
    executor
      .select({ id: locs.id })
      .from(locs)
      .where(and(eq(locs.companyId, companyId), gt(locs.updatedAt, infoRequestedAt)))
      .limit(1),
    executor
      .select({ id: contacts.id })
      .from(contacts)
      .where(and(eq(contacts.companyId, companyId), gt(contacts.createdAt, infoRequestedAt)))
      .limit(1),
  ]);
  return company.length > 0 || location.length > 0 || contact.length > 0;
}

export async function findCompanyForUser(
  executor: DbExecutor,
  userId: string,
  options: { forUpdate?: boolean } = {},
): Promise<CompanyRow | null> {
  const [member] = await executor
    .select({ companyId: members.companyId })
    .from(members)
    .where(eq(members.userId, userId))
    .orderBy(asc(members.createdAt));
  return member ? loadCompany(executor, member.companyId, options) : null;
}

/** The signed-in employer's company, or a 404 telling them to register it first. */
export async function requireOwnCompany(
  executor: DbExecutor,
  actor: Actor,
  options: { forUpdate?: boolean } = {},
): Promise<CompanyRow> {
  // Audit 2026-11-11 (H-03): honour companyId when present — it comes from
  // the employer's own membership, so honouring it grants nothing new; the
  // membership lookup below stays the fallback.
  if (actor.companyId) {
    return loadCompany(executor, actor.companyId, options);
  }
  const row = await findCompanyForUser(executor, actor.userId, options);
  if (!row) throw new NotFoundError('Company profile');
  return row;
}

const toLocationView = (row: typeof locs.$inferSelect): CompanyLocationView => ({
  id: row.id,
  kind: row.kind,
  label: row.label,
  addressLine: row.addressLine,
  cityCode: row.cityCode,
  areaCode: row.areaCode,
  location: row.location,
});

export async function latestVerification(
  executor: DbExecutor,
  companyId: string,
): Promise<VerificationRow | null> {
  const [row] = await executor
    .select()
    .from(ver)
    .where(eq(ver.companyId, companyId))
    .orderBy(desc(ver.round))
    .limit(1);
  return row ?? null;
}

export async function openVerification(
  executor: DbExecutor,
  companyId: string,
  options: { forUpdate?: boolean } = {},
): Promise<VerificationRow | null> {
  const query = executor
    .select()
    .from(ver)
    .where(and(eq(ver.companyId, companyId), inArray(ver.state, [...OPEN_VERIFICATION_STATES])));
  const [row] = options.forUpdate ? await query.for('update') : await query;
  return row ?? null;
}

export function toVerificationSummary(row: VerificationRow, now = new Date()): VerificationSummary {
  return {
    id: row.id,
    round: row.round,
    state: row.state,
    assignedVerifierId: row.assignedVerifierId ?? null,
    submittedAt: row.submittedAt.toISOString(),
    clockStartedAt: row.clockStartedAt.toISOString(),
    slaDueOn: row.slaDueOn,
    sla: slaStatus(row.state, row.slaDueOn, pktDate(now)),
    infoRequest: row.infoRequest,
    infoRequestedAt: row.infoRequestedAt?.toISOString() ?? null,
    employerNote: row.employerNote,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    rejectionReasonCode: row.rejectionReasonCode,
    decisionNote: row.decisionNote,
  };
}

// ─── Readiness ─────────────────────────────────────────────────────────

/**
 * What still blocks submission: a main contact and the branch. Company
 * documents were removed entirely (2026-12-09): they no longer block
 * submission or verification, and the head office is no longer required
 * either — the verifier's visit-note address is the head office address
 * for field-visit companies, and employers still enter their head office
 * in their own submit flow.
 */
export async function submissionMissing(executor: DbExecutor, row: CompanyRow): Promise<string[]> {
  const contactRows = await executor
    .select({ isPrimary: contacts.isPrimary })
    .from(contacts)
    .where(eq(contacts.companyId, row.id));
  const missing: string[] = [];
  if (!contactRows.some((r) => r.isPrimary)) missing.push('a main contact person');
  if (!row.branchId) missing.push('a branch');
  return missing;
}

// ─── Full view ─────────────────────────────────────────────────────────

export async function buildCompanyView(
  executor: DbExecutor,
  row: CompanyRow,
): Promise<CompanyView> {
  const [contactRows, locationRows, latest, branch] = await Promise.all([
    executor
      .select()
      .from(contacts)
      .where(eq(contacts.companyId, row.id))
      .orderBy(desc(contacts.isPrimary), asc(contacts.sortOrder)),
    executor
      .select()
      .from(locs)
      .where(and(eq(locs.companyId, row.id), isNull(locs.archivedAt)))
      .orderBy(asc(locs.createdAt)),
    latestVerification(executor, row.id),
    row.branchId ? getBranchContact(row.branchId, executor) : Promise.resolve(null),
  ]);
  const hq = locationRows.find((l) => l.kind === 'HQ');
  const missing = await submissionMissing(executor, row);
  return {
    id: row.id,
    status: row.status,
    branch,
    details: {
      legalName: row.legalName,
      tradeName: row.tradeName,
      legalStructure: row.legalStructure,
      ntn: row.ntn,
      registrationNo: row.registrationNo,
      industryCode: row.industryCode,
      sizeBand: row.sizeBand,
      website: row.website,
      description: row.description,
    },
    contacts: contactRows.map((r) => ({
      name: r.name,
      designation: r.designation,
      phone: r.phone,
      email: r.email,
      isPrimary: r.isPrimary,
    })),
    headOffice: hq ? toLocationView(hq) : null,
    sites: locationRows.filter((l) => l.kind === 'SITE').map(toLocationView),
    missing,
    verification: latest ? toVerificationSummary(latest) : null,
    editable: companyEditability(row.status),
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    registrationVerifiedSignedAt: row.registrationVerifiedSignedAt?.toISOString() ?? null,
    registrationVerifiedSignedBy: row.registrationVerifiedSignedBy,
    createdAt: row.createdAt.toISOString(),
  };
}

// ─── Shared write helpers ──────────────────────────────────────────────

/** City + optional area (which must be in that city), both active. */
export async function assertCityArea(
  executor: DbExecutor,
  input: { cityCode: string; areaCode: string | null },
): Promise<void> {
  const city = (
    await assertActiveMasterData(executor, 'CITY', [input.cityCode], () => 'cityCode')
  ).get(input.cityCode)!;
  if (!input.areaCode) return;
  const area = (
    await assertActiveMasterData(executor, 'AREA', [input.areaCode], () => 'areaCode')
  ).get(input.areaCode)!;
  if (area.parentId !== city.id) {
    throw new ValidationError([{ path: 'areaCode', message: `This area is not in ${city.label}` }]);
  }
}

/** SLA due date for a round whose clock starts at `from` (owner decision 8). */
export async function verificationDueOn(from: Date): Promise<string> {
  const [days, calendar] = await Promise.all([
    getSetting('verification.sla_working_days'),
    getWorkingCalendar(),
  ]);
  return slaDueDate(from, days, calendar);
}

/** Appends one row to the append-only verification history. */
export async function recordTransition(
  tx: Transaction,
  entry: {
    verificationId: string;
    companyId: string;
    event: VerificationEvent;
    fromStatus: CompanyStatus | null;
    toStatus: CompanyStatus;
    actorId: string | null;
    note?: string | null;
    reasonCode?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await tx.insert(hist).values({
    verificationId: entry.verificationId,
    companyId: entry.companyId,
    event: entry.event,
    fromStatus: entry.fromStatus,
    toStatus: entry.toStatus,
    actorId: entry.actorId,
    note: entry.note ?? null,
    reasonCode: entry.reasonCode ?? null,
    metadata: entry.metadata ?? null,
  });
}
