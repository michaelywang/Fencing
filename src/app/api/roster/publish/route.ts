import { apiRoute, readJson } from "@/server/http";
import type { Body } from "@/server/apiInput";
import { setRosterPublished } from "@/server/services/roster";

export const POST = apiRoute("coach", async ({ req, user }) => ({ roster: await setRosterPublished(user, await readJson<Body>(req)) }));
