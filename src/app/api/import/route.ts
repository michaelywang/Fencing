import { apiRoute, readJson } from "@/server/http";
import { runImport } from "@/server/services/transfer";
import { bool, uuidOrThrow, type Body } from "@/server/apiInput";
import { badRequest } from "@/server/errors";
import { isUuid } from "@/server/services/ids";

/** File name → media id for pictures uploaded with the import (ids are checked against the media table). */
function imageMap(v: unknown): Record<string, string> | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "object" || Array.isArray(v)) throw badRequest("Invalid image list.");
  const entries = Object.entries(v as Body);
  if (entries.length > 300) throw badRequest("Too many images (at most 300 per import).");
  const out: Record<string, string> = {};
  for (const [name, id] of entries) {
    if (!isUuid(id) || name.length > 200) throw badRequest("Invalid image list.");
    out[name] = id;
  }
  return out;
}

/**
 * Import the JSON planning format (see docs/IMPORT_FORMAT.md) INTO ONE TRACK.
 * `dryRun: true` (default) validates and reports without saving. Shared drills,
 * templates, venues and season dates change only with `updateShared: true`.
 * Imports never change the public schedule.
 * `scope: "future"` (default) leaves past practices exactly as they are; `"all"` may change them.
 * `replace: true` moves this track's events of the file's kinds that are not in the file to Trash (one batch).
 */
export const POST = apiRoute("coach", async ({ req, user }) => {
  const body = await readJson<Body>(req, 5_000_000);
  return runImport(user, body.data, {
    dryRun: body.dryRun !== false,
    trackId: uuidOrThrow(body.trackId, "track"),
    updateShared: bool(body.updateShared),
    scope: body.scope === "all" ? "all" : "future",
    replace: bool(body.replace),
    images: imageMap(body.images),
  });
});
