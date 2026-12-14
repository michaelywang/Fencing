import { apiRoute, readJson } from "@/server/http";
import { runCompetitionSync } from "@/server/services/competitions";
import { bool, type Body } from "@/server/apiInput";

export const maxDuration = 60;

/** "Check the official schedule now". `dryRun: true` only reports what would change. */
export const POST = apiRoute("coach", async ({ req, user }) => {
  const body = await readJson<Body>(req);
  return runCompetitionSync(user, { trigger: "manual", dryRun: bool(body.dryRun) });
});
