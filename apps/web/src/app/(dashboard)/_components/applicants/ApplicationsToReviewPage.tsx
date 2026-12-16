import type { Role } from '@jobbank/shared';
import Link from 'next/link';
import { requireRole } from '@/domains/auth';
import { listApplicationsToReview } from '@/domains/placement';

export async function ApplicationsToReviewPage({
  role,
  applicantPath,
}: {
  role: Role;
  applicantPath: string;
}) {
  const { actor } = await requireRole(role);
  const applications = await listApplicationsToReview(actor);

  return (
    <div className="grid w-full gap-6">
      <header className="grid gap-1">
        <h1 className="text-fg text-2xl font-semibold">Applications to review</h1>
        <p className="text-fg-muted text-sm">
          Applicant-submitted applications in your branch scope. Review them from the applicant
          profile.
        </p>
      </header>
      {applications.length === 0 ? (
        <div className="border-border bg-surface rounded-xl border p-8 text-center">
          <p className="text-fg-muted text-sm">There are no applications to review.</p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {applications.map((application) => (
            <li
              key={application.id}
              className="border-border bg-surface flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4"
            >
              <div>
                <p className="text-fg font-semibold">{application.jobTitle}</p>
                <p className="text-fg-muted text-sm">
                  {application.companyName} · {application.applicantName}
                </p>
                <p className="text-fg-muted mt-1 text-xs">
                  Applied {new Date(application.appliedAt).toLocaleDateString('en-PK')}
                </p>
              </div>
              <Link
                href={`${applicantPath}/${application.applicantId}`}
                className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
              >
                Review applicant
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
