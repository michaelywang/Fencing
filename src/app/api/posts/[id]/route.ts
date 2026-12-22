import { apiRoute, readJson } from "@/server/http";
import type { Body } from "@/server/apiInput";
import { deleteDraft, updatePost } from "@/server/services/posts";

/** Edit and/or change status: `{ baseVersion, post?, status? }`. */
export const PUT = apiRoute<{ id: string }>("coach", async ({ req, user, params }) => ({ post: await updatePost(user, params.id, await readJson<Body>(req)) }));
/** Only drafts that were never published. */
export const DELETE = apiRoute<{ id: string }>("coach", async ({ req, user, params }) => {
  await deleteDraft(user, params.id, Number((await readJson<Body>(req)).baseVersion));
  return { ok: true };
});
