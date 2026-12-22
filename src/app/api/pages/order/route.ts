import { apiRoute, readJson } from "@/server/http";
import { idList, type Body } from "@/server/apiInput";
import { listSections, reorderSections } from "@/server/services/pages";

/** `{ page, ids, expected }`: the new order, and the order the coach started from. */
export const PUT = apiRoute("coach", async ({ req, user }) => {
  const body = await readJson<Body>(req);
  await reorderSections(user, body.page, idList(body.ids, 200), idList(body.expected, 200));
  return { sections: await listSections() };
});
