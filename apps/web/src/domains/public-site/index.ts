import 'server-only';
import { schema } from '@jobbank/db';
import { and, count, desc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';

const j = schema.jobs;
const c = schema.companies;
const b = schema.branches;
const jl = schema.jobLocations;
const md = schema.masterData;

const publicJobWhere = (now = new Date()) =>
  and(
    eq(c.status, 'VERIFIED'),
    inArray(j.status, ['OPEN', 'PAUSED']),
    or(isNull(j.closesAt), gt(j.closesAt, now)),
    sql`${j.vacanciesFilled} < ${j.vacancies}`,
  );

export interface PublicJob {
  id: string;
  title: string;
  companyName: string;
  location: string;
  cityCode: string | null;
  categoryCode: string;
  categoryLabel: string;
  description: string;
  jobType: string;
  jobTypeLabel: string;
  salaryMin: number | null;
  salaryMax: number | null;
  status: 'OPEN' | 'PAUSED';
  publishedAt: string | null;
  closesAt: string | null;
}

export interface PublicBranch {
  id: string;
  name: string;
  city: string;
  address: string | null;
  phone: string | null;
}

export interface PublicSiteData {
  jobs: PublicJob[];
  jobCount: number;
  openJobCount: number;
  partners: string[];
  partnerCount: number;
  cities: { code: string; label: string }[];
}

export async function listPublicJobs(): Promise<PublicJob[]> {
  const rows = await db
    .select({
      id: j.id,
      title: j.title,
      companyName: sql<string>`coalesce(nullif(${c.tradeName}, ''), ${c.legalName})`,
      branchCity: b.city,
      categoryCode: j.categoryCode,
      description: j.description,
      jobType: j.jobType,
      salaryMin: j.salaryMin,
      salaryMax: j.salaryMax,
      status: j.status,
      publishedAt: j.publishedAt,
      closesAt: j.closesAt,
    })
    .from(j)
    .innerJoin(c, eq(c.id, j.companyId))
    .innerJoin(b, eq(b.id, j.branchId))
    .where(publicJobWhere())
    .orderBy(desc(j.publishedAt), desc(j.createdAt));

  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const [locations, labels] = await Promise.all([
    db
      .select({ jobId: jl.jobId, cityCode: jl.cityCode })
      .from(jl)
      .where(inArray(jl.jobId, ids))
      .orderBy(jl.createdAt),
    db
      .select({ code: md.code, label: md.label, type: md.type })
      .from(md)
      .where(and(inArray(md.type, ['CITY', 'JOB_CATEGORY']), eq(md.isActive, true))),
  ]);

  const cityLabels = new Map(
    labels.filter((item) => item.type === 'CITY').map((item) => [item.code, item.label]),
  );
  const categoryLabels = new Map(
    labels.filter((item) => item.type === 'JOB_CATEGORY').map((item) => [item.code, item.label]),
  );
  const locationByJob = new Map<string, string>();
  const cityCodeByJob = new Map<string, string>();
  for (const location of locations) {
    if (locationByJob.has(location.jobId)) continue;
    cityCodeByJob.set(location.jobId, location.cityCode);
    locationByJob.set(location.jobId, cityLabels.get(location.cityCode) ?? location.cityCode);
  }

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    companyName: row.companyName,
    location: locationByJob.get(row.id) ?? row.branchCity,
    cityCode: cityCodeByJob.get(row.id) ?? null,
    categoryCode: row.categoryCode,
    categoryLabel: categoryLabels.get(row.categoryCode) ?? row.categoryCode,
    description: row.description,
    // A legacy row with a null job type must not crash the whole page (QA 1.1).
    jobType: row.jobType ?? 'FULL_TIME',
    jobTypeLabel: (row.jobType ?? 'FULL_TIME').replaceAll('_', ' ').toLowerCase(),
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    status: row.status as PublicJob['status'],
    publishedAt: row.publishedAt?.toISOString() ?? null,
    closesAt: row.closesAt?.toISOString() ?? null,
  }));
}

export async function getPublicSiteData(): Promise<PublicSiteData> {
  const [jobs, jobCountRows, openJobCountRows, partnerRows, partnerCountRows, cities] =
    await Promise.all([
      listPublicJobs(),
      db
        .select({ jobCount: count() })
        .from(j)
        .innerJoin(c, eq(c.id, j.companyId))
        .where(publicJobWhere()),
      db
        .select({ openJobCount: count() })
        .from(j)
        .innerJoin(c, eq(c.id, j.companyId))
        .where(and(publicJobWhere(), eq(j.status, 'OPEN'))),
      db
        .select({
          legalName: c.legalName,
          tradeName: c.tradeName,
        })
        .from(c)
        .where(eq(c.status, 'VERIFIED'))
        .orderBy(desc(c.verifiedAt), desc(c.createdAt))
        .limit(8),
      db.select({ partnerCount: count() }).from(c).where(eq(c.status, 'VERIFIED')),
      db
        .select({ code: md.code, label: md.label })
        .from(md)
        .where(and(eq(md.type, 'CITY'), eq(md.isActive, true)))
        .orderBy(md.sortOrder, md.label),
    ]);

  return {
    jobs,
    jobCount: Number(jobCountRows[0]?.jobCount ?? 0),
    openJobCount: Number(openJobCountRows[0]?.openJobCount ?? 0),
    partners: partnerRows.map((row) => row.tradeName?.trim() || row.legalName),
    partnerCount: Number(partnerCountRows[0]?.partnerCount ?? 0),
    cities,
  };
}

export async function listPublicBranches(): Promise<PublicBranch[]> {
  return db
    .select({
      id: b.id,
      name: b.name,
      city: b.city,
      address: b.address,
      phone: b.phone,
    })
    .from(b)
    .where(eq(b.isActive, true))
    .orderBy(b.city, b.name);
}
