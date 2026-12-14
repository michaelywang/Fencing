import { apiRoute } from "@/server/http";
import { competitionStatus } from "@/server/services/competitions";

/** Status of the official-schedule sync (coach-only). */
export const GET = apiRoute("coach", async () => competitionStatus());
