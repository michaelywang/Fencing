import { apiRoute, readJson } from "@/server/http";
import type { Body } from "@/server/apiInput";
import { createSection, listSections } from "@/server/services/pages";

export const GET = apiRoute("coach", async () => ({ sections: await listSections() }));
export const POST = apiRoute("coach", async ({ req, user }) => {
  const body = await readJson<Body>(req);
  return { section: await createSection(user, body.page, body.section) };
});
