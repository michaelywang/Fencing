import { apiRoute, readJson } from "@/server/http";
import { updateCompetitionSettings } from "@/server/services/competitions";
import type { Body } from "@/server/apiInput";

/** Administrators: the official schedule link and whether changes are published automatically. */
export const PATCH = apiRoute("admin", async ({ req, user }) => {
  const body = await readJson<Body>(req);
  await updateCompetitionSettings(user, {
    sourceUrl: typeof body.sourceUrl === "string" ? body.sourceUrl : undefined,
    autoPublish: typeof body.autoPublish === "boolean" ? body.autoPublish : undefined,
  });
  return { ok: true };
});
