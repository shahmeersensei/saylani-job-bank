import { z } from 'zod';
import { updateBranchSetting } from '@/domains/settings';
import { apiHandler, ok } from '@/domains/shared/http';

/** PUT /api/v1/settings/branch/{key} — Branch Admin sets a branch-scoped override. */
export const PUT = apiHandler({
  permission: 'settings:manage',
  params: z.object({ key: z.string().max(80) }),
  body: z.object({ value: z.unknown() }),
  handler: async ({ ctx, actor, params, body }) =>
    ok(await updateBranchSetting({ ...ctx, actor: actor! }, params.key, body.value)),
});
