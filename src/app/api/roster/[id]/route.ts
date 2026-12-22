import { apiRoute, readJson } from "@/server/http";
import type { Body } from "@/server/apiInput";
import { removeFencer, updateFencer } from "@/server/services/roster";

export const PUT = apiRoute<{ id: string }>("coach", async ({ req, user, params }) => ({ fencer: await updateFencer(user, params.id, await readJson<Body>(req)) }));
export const DELETE = apiRoute<{ id: string }>("coach", async ({ req, user, params }) => {
  await removeFencer(user, params.id, (await readJson<Body>(req)).baseVersion);
  return { ok: true };
});
