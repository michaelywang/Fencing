import { apiRoute, readJson } from "@/server/http";
import { updateTheme } from "@/server/services/curriculum";

/** Rename, recolor, move to another weapon, reorder, archive/restore. */
export const PATCH = apiRoute<{ id: string }>("coach", async ({ req, user, params }) => ({ theme: await updateTheme(user, params.id, await readJson(req)) }));
