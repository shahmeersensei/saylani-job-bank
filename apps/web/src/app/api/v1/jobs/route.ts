import { z } from 'zod';
import { JOB_SORTABLE, jobFilters, listJobs, staffCreateJob } from '@/domains/job';
import { apiHandler, created, ok } from '@/domains/shared/http';
import { parseListQuery } from '@/domains/shared/pagination';
import { createJobSchema, jobLocationSchema, jobRequirementsSchema } from '@jobbank/shared';

/** GET /api/v1/jobs — branch-scoped job list (Branch Admin / Super Admin). */
export const GET = apiHandler({
  permission: 'job:read',
  handler: async ({ actor, request }) => {
    const query = parseListQuery(new URL(request.url).searchParams, {
      sortable: [...JOB_SORTABLE],
      defaultSort: { field: 'createdAt', direction: 'desc' },
      filters: jobFilters,
    });
    return ok(await listJobs(actor!, query));
  },
});

/** POST /api/v1/jobs — Verifier posts a job for a branch company; it goes live (OPEN) immediately. */
export const POST = apiHandler({
  permission: 'job:manage',
  idempotent: true,
  body: createJobSchema.extend({
    companyId: z.uuid(),
    requirements: jobRequirementsSchema.optional(),
    location: jobLocationSchema.optional(),
  }),
  handler: async ({ ctx, actor, body }) => {
    const { companyId, requirements, location, ...input } = body;
    const job = await staffCreateJob(
      { ...ctx, actor: actor! },
      companyId,
      input,
      requirements,
      location,
    );
    return created(job);
  },
});
