import { apiRoute, readJson } from "@/server/http";
import { createCategory } from "@/server/services/curriculum";

export const POST = apiRoute("coach", async ({ req, user }) => ({ category: await createCategory(user, await readJson(req)) }));
