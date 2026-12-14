import { apiRoute, readJson } from "@/server/http";
import { applyAutoMap, previewAutoMap } from "@/server/services/curriculum";
import { bool, str, uuidOrThrow, type Body } from "@/server/apiInput";

/** Suggest themes for a track's unmapped drills (preview), or apply them (drafts — publish as usual). */
export const POST = apiRoute("coach", async ({ req, user }) => {
  const body = await readJson<Body>(req);
  const trackId = uuidOrThrow(body.trackId, "track");
  const from = str(body.from, 10) || null;
  return bool(body.apply) ? applyAutoMap(user, trackId, { from }) : previewAutoMap(trackId, { from });
});
