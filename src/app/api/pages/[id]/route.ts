import { apiRoute, readJson } from "@/server/http";
import type { Body } from "@/server/apiInput";
import { deleteSection, updateSection } from "@/server/services/pages";

export const PUT = apiRoute<{ id: string }>("coach", async ({ req, user, params }) => ({ section: await updateSection(user, params.id, await readJson<Body>(req)) }));
/** Only unpublished sections. */
export const DELETE = apiRoute<{ id: string }>("coach", async ({ req, user, params }) => {
  await deleteSection(user, params.id, (await readJson<Body>(req)).baseVersion);
  return { ok: true };
});
