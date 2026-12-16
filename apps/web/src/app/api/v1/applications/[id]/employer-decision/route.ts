import { z } from 'zod';
import { decideReferredCandidate, employerDecisionSchema } from '@/domains/placement';
import { apiHandler, ok } from '@/domains/shared/http';

const params = z.object({ id: z.uuid() });

/**
 * POST /api/v1/applications/{id}/employer-decision — employer holds,
 * extends an offer to (hire path), or rejects a candidate staff referred
 * to their company.
 */
export const POST = apiHandler({
  permission: 'decision:employer',
  params,
  body: employerDecisionSchema,
  handler: async ({ ctx, actor, params: p, body }) =>
    ok(await decideReferredCandidate({ ...ctx, actor: actor! }, p.id, body)),
});
