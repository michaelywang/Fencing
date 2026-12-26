import { apiRoute, readJson } from "@/server/http";
import { createDrill, listDrills } from "@/server/services/library";

export const GET = apiRoute("coach", async ({ req }) => {
  const p = req.nextUrl.searchParams;
  return { drills: await listDrills({ deleted: p.get("deleted") === "1", trackId: p.get("track") }) };
});
export const POST = apiRoute("coach", async ({ req, user }) => {
  const body = await readJson<{ drill?: unknown; trackId?: string | null }>(req);
  return { drill: await createDrill(user, body.drill ?? body, { trackId: body.trackId ?? null }) };
});
