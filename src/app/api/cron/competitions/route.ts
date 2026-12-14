import { NextResponse, type NextRequest } from "next/server";
import { runCompetitionSync } from "@/server/services/competitions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily check of the official competition schedule (Vercel Cron, see vercel.json).
 * With CRON_SECRET set, only Vercel's scheduler (which sends it as a bearer
 * token) may call this. Without it, the endpoint still refuses to run more than
 * once every ~20 hours, so it cannot be used to hammer either site.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: { code: "unauthorized", message: "Unauthorized" } }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const result = await runCompetitionSync(null, { trigger: "cron" });
    return NextResponse.json(
      { status: result.status, counts: result.summary?.counts ?? null, error: result.error },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("[cron] competition sync failed", e);
    return NextResponse.json({ status: "error" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
