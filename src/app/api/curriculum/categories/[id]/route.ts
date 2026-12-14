import { apiRoute, readJson } from "@/server/http";
import { updateCategory } from "@/server/services/curriculum";

export const PATCH = apiRoute<{ id: string }>("coach", async ({ req, user, params }) => ({ category: await updateCategory(user, params.id, await readJson(req)) }));
