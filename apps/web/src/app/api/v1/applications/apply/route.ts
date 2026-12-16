import { applyToJob, applyToJobSchema } from '@/domains/placement';
import { apiHandler, created } from '@/domains/shared/http';

/** POST /api/v1/applications/apply — an applicant applies to a live public job. */
export const POST = apiHandler({
  roles: ['APPLICANT'],
  permission: 'applicant:self',
  body: applyToJobSchema,
  idempotent: true,
  handler: async ({ ctx, actor, body }) =>
    created(await applyToJob({ ...ctx, actor: actor! }, body)),
});
