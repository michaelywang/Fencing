import { apiRoute } from "@/server/http";
import { knownExercises } from "@/server/services/suggestions";

/** Exercises to offer while planning: earlier practices, the library and the prevention page. */
export const GET = apiRoute("coach", async ({ req }) => {
  const p = req.nextUrl.searchParams;
  return knownExercises({ trackId: p.get("track"), date: p.get("date"), except: p.get("except") });
});
