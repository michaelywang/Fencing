import { apiRoute, readJson } from "@/server/http";
import { createTheme } from "@/server/services/curriculum";

export const POST = apiRoute("coach", async ({ req, user }) => ({ theme: await createTheme(user, await readJson(req)) }));
