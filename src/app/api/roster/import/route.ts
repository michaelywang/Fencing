import { apiRoute, readJson } from "@/server/http";
import type { Body } from "@/server/apiInput";
import { importRoster } from "@/server/services/roster";

/** Preview (`dryRun`, the default) or save an uploaded list. */
export const POST = apiRoute("coach", async ({ req, user }) => importRoster(user, await readJson<Body>(req)));
