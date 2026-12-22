import { apiRoute, readJson } from "@/server/http";
import type { Body } from "@/server/apiInput";
import { deleteResult, saveResult } from "@/server/services/results";

type P = { id: string; team: string };

/** One team's result of one event: `{ baseVersion, result }` (baseVersion 0 = first entry). */
export const PUT = apiRoute<P>("coach", async ({ req, user, params }) => ({ result: await saveResult(user, params.id, params.team, await readJson<Body>(req)) }));
export const DELETE = apiRoute<P>("coach", async ({ req, user, params }) => {
  await deleteResult(user, params.id, params.team, (await readJson<Body>(req)).baseVersion);
  return { ok: true };
});
