import { apiRoute } from "@/server/http";
import { getCurriculum } from "@/server/services/curriculum";

export const GET = apiRoute("coach", async () => ({ curriculum: await getCurriculum() }));
