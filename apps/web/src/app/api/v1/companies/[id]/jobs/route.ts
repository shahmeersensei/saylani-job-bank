import { z } from 'zod';
import { staffCreateJob } from '@/domains/job';
import { apiHandler, created } from '@/domains/shared/http';
import { createJobSchema, jobLocationSchema } from '@jobbank/shared';

/** POST /api/v1/companies/[id]/jobs — create a job for this company (verifier-only; goes live immediately). */
export const POST = apiHandler({
  permission: 'job:manage',
  params: z.object({ id: z.uuid() }),
  // 2026-12-09: the location must be in this schema — zod strips unknown
  // keys, so without it the form's location never reached staffCreateJob
  // and a verifier post failed the publish-readiness check.
  body: createJobSchema.extend({
    location: jobLocationSchema.optional(),
  }),
  idempotent: true,
  handler: async ({ ctx, actor, params, body }) => {
    const { location, ...input } = body;
    return created(
      await staffCreateJob({ ...ctx, actor: actor! }, params.id, input, undefined, location),
    );
  },
});
