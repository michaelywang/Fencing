import { apiRoute, readJson } from "@/server/http";
import { updateAppearance } from "@/server/services/settings";

/** Site colors: a preset plus optional per-color overrides and the selected-button style. Administrators only. */
export const PUT = apiRoute("admin", async ({ req, user }) => ({ settings: await updateAppearance(user, await readJson(req)) }));
