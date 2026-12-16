import { ArrowLeft } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Badge, Link } from '@/components/atoms';
import { requireRole } from '@/domains/auth';
import { getApplicationForEmployer } from '@/domains/placement';
import { masterDataLabels } from '@/domains/settings';
import { NotFoundError } from '@/domains/shared/errors';
import { formatDate, formatDateTime } from '@/lib/format/date';
import { CandidateActions } from '../../../_components/CandidateActions';

export const metadata = { title: 'Referred candidate' };

const STATUS_LABELS: Record<string, string> = {
  FORWARDED: 'Referred',
  EMPLOYER_INTERVIEW_SCHEDULED: 'Interview scheduled',
  EMPLOYER_INTERVIEW_POSTPONED: 'Interview postponed',
  EMPLOYER_INTERVIEW_CANCELLED: 'Interview cancelled',
  ON_HOLD: 'On hold',
  OFFER_EXTENDED: 'Offer extended',
  EMPLOYER_REJECTED: 'Not selected',
  APPLICANT_REFUSED: 'Offer refused',
  HIRED: 'Hired',
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-border bg-surface grid gap-3 rounded-xl border p-5">
      <h2 className="text-fg font-medium">{title}</h2>
      {children}
    </div>
  );
}

export default async function EmployerCandidatePage({
  params,
}: {
  params: Promise<{ id: string; applicationId: string }>;
}) {
  const { actor } = await requireRole('EMPLOYER');
  const { id, applicationId } = await params;

  try {
    const [application, labels] = await Promise.all([
      getApplicationForEmployer(actor, applicationId),
      masterDataLabels(['SKILL', 'LANGUAGE', 'CITY', 'EDUCATION_LEVEL', 'JOB_CATEGORY']),
    ]);
    // The URL job must be the job this candidate was referred for.
    if (application.jobId !== id) return notFound();

    const { applicant } = application;
    const label = (group: string, code: string) => labels[group]?.[code] ?? code;

    return (
      <div className="grid w-full gap-6">
        <div>
          <Link
            href={`/employer/jobs/${id}`}
            variant="unstyled"
            className="text-fg-muted mb-3 flex items-center gap-1 text-sm hover:underline"
          >
            <ArrowLeft className="size-4" />
            Back to job
          </Link>
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-fg text-2xl font-semibold">{applicant.fullName}</h1>
              <p className="text-fg-muted mt-1 text-sm">
                Referred for {application.jobTitle}
                {applicant.cityCode ? ` · ${label('CITY', applicant.cityCode)}` : ''}
                {applicant.referredBy
                  ? ` · referred by ${applicant.referredBy.name}${applicant.referredBy.branchName ? ` (${applicant.referredBy.branchName})` : ''} on ${formatDate(applicant.referredBy.referredAt)}`
                  : ''}
              </p>
            </div>
            <Badge tone="info">{STATUS_LABELS[application.status] ?? application.status}</Badge>
          </header>
        </div>

        {application.note && (
          <Section title="Note from Job Bank staff">
            <p className="text-fg-muted text-sm whitespace-pre-wrap">{application.note}</p>
          </Section>
        )}

        {application.employerInterviewAt && (
          <Section title="Employer interview">
            <p className="text-fg-muted text-sm">
              {formatDateTime(application.employerInterviewAt)}
              {application.employerInterviewLocation
                ? ` · ${application.employerInterviewLocation}`
                : ''}
              {application.employerInterviewNote ? ` — ${application.employerInterviewNote}` : ''}
            </p>
          </Section>
        )}

        {applicant.skills.length > 0 && (
          <Section title="Skills">
            <ul className="grid gap-1 text-sm">
              {applicant.skills.map((skill) => (
                <li key={skill.skillCode} className="text-fg-muted">
                  <span className="text-fg font-medium">{label('SKILL', skill.skillCode)}</span>
                  {` — ${skill.level.toLowerCase()}, ${skill.years} year${skill.years === 1 ? '' : 's'}`}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {applicant.experience.length > 0 && (
          <Section title="Experience">
            <ul className="grid gap-3 text-sm">
              {applicant.experience.map((exp, index) => (
                <li key={`${exp.employerName}-${index}`}>
                  <p className="text-fg font-medium">
                    {exp.jobTitle} · {exp.employerName}
                  </p>
                  <p className="text-fg-muted text-xs">
                    {exp.startMonth} – {exp.isCurrent ? 'present' : (exp.endMonth ?? '')}
                  </p>
                  {exp.description && (
                    <p className="text-fg-muted mt-1 whitespace-pre-wrap">{exp.description}</p>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {applicant.education.length > 0 && (
          <Section title="Education">
            <ul className="grid gap-1 text-sm">
              {applicant.education.map((edu, index) => (
                <li key={`${edu.levelCode}-${index}`} className="text-fg-muted">
                  <span className="text-fg font-medium">
                    {label('EDUCATION_LEVEL', edu.levelCode)}
                  </span>
                  {edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ''}
                  {edu.institution ? ` · ${edu.institution}` : ''}
                  {edu.completionYear ? ` · ${edu.completionYear}` : ''}
                  {edu.isCurrent ? ' · in progress' : ''}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {(applicant.languages.length > 0 || applicant.certifications.length > 0) && (
          <Section title="Languages & certifications">
            {applicant.languages.length > 0 && (
              <p className="text-fg-muted text-sm">
                {applicant.languages
                  .map(
                    (l) => `${label('LANGUAGE', l.languageCode)} (${l.proficiency.toLowerCase()})`,
                  )
                  .join(', ')}
              </p>
            )}
            {applicant.certifications.map((cert, index) => (
              <p key={`${cert.name}-${index}`} className="text-fg-muted text-sm">
                {cert.name}
                {cert.issuer ? ` · ${cert.issuer}` : ''}
              </p>
            ))}
          </Section>
        )}

        {applicant.preferences && (
          <Section title="Job preferences">
            <p className="text-fg-muted text-sm">
              {applicant.preferences.categoryCodes
                .map((code) => label('JOB_CATEGORY', code))
                .join(', ')}
              {applicant.preferences.minSalaryPkr
                ? ` · expected from PKR ${applicant.preferences.minSalaryPkr.toLocaleString('en-PK')}/month`
                : ''}
              {applicant.preferences.availableFrom
                ? ` · available from ${formatDate(applicant.preferences.availableFrom)}`
                : ''}
            </p>
          </Section>
        )}

        <p className="text-fg-muted text-xs">
          Contact details stay with Job Bank — interview and offer updates reach the candidate
          in-app.
        </p>

        <CandidateActions applicationId={application.id} status={application.status} />
      </div>
    );
  } catch (e) {
    if (e instanceof NotFoundError) return notFound();
    throw e;
  }
}
