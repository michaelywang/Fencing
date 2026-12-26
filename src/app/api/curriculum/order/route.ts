import { apiRoute, readJson } from "@/server/http";
import { setCurriculumOrder } from "@/server/services/curriculum";

/** Puts themes, or the subcategories of one theme, in a new order. */
export const POST = apiRoute("coach", async ({ req, user }) => ({ curriculum: await setCurriculumOrder(user, await readJson(req)) }));
