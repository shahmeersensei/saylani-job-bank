import Link from 'next/link';
import { requireRole } from '@/domains/auth';
import { listStaffJobReferrals } from '@/domains/job';
import { formatDate } from '@/lib/format/date';

export const metadata = { title: 'Referrals — Saylani Job Bank' };

export default async function StaffReferralsPage() {
  const { actor } = await requireRole('STAFF');
  const referrals = await listStaffJobReferrals(actor);

  return (
    <div className="grid w-full gap-6">
      <header className="grid gap-1">
        <h1 className="text-fg text-2xl font-semibold">Referrals</h1>
        <p className="text-fg-muted text-sm">Jobs referred to applicants in your branch scope.</p>
      </header>
      {referrals.length === 0 ? (
        <div className="border-border bg-surface rounded-xl border p-8 text-center">
          <p className="text-fg-muted text-sm">No referrals yet.</p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {referrals.map((referral) => (
            <li
              key={referral.id}
              className="border-border bg-surface flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4"
            >
              <div className="grid gap-1">
                <p className="text-fg font-semibold">{referral.jobTitle}</p>
                <p className="text-fg-muted text-sm">
                  {referral.applicantName} · {referral.companyName}
                </p>
                <p className="text-fg-muted text-xs">
                  Referred {formatDate(referral.referredAt)}
                  {referral.referredByName ? ` by ${referral.referredByName}` : ''}
                </p>
                {referral.note && <p className="text-fg-muted text-sm">“{referral.note}”</p>}
              </div>
              <Link
                href={`/staff/applicants/${referral.applicantId}`}
                className="border-border-strong text-fg hover:bg-surface-muted rounded-full border px-4 py-2 text-sm font-medium"
              >
                View applicant
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
