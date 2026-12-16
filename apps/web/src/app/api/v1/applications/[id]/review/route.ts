import { z } from 'zod';
import {
  reviewApplicantApplication,
  reviewApplicantApplicationSchema,
} from '@/domains/placement';
import { apiHandler, ok } from '@/domains/shared/http';

/** POST /api/v1/applications/{id}/review — staff review of an applicant-submitted application. */
export const POST = apiHandler({
  roles: ['STAFF', 'BRANCH_ADMIN'],
  permission: 'match_case:manage',
  params: z.object({ id: z.uuid() }),
  body: reviewApplicantApplicationSchema,
  handler: async ({ ctx, actor, params, body }) =>
    ok(await reviewApplicantApplication({ ...ctx, actor: actor! }, params.id, body)),
});
