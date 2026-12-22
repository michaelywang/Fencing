import { NextResponse, type NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";

const commit = () => (process.env.VERCEL_GIT_COMMIT_SHA ? { commit: process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) } : {});

/**
 * Liveness: GET /api/health → 200 when the app is running.
 * Readiness: GET /api/health?db=1 → also checks the database connection.
 * `commit` is the first seven characters of the deployed commit, so anyone can
 * tell which version is running (absent outside Vercel). No other data is returned.
 */
export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get("db") === "1") {
    try {
      await getDb().execute(sql`select 1`);
    } catch {
      return NextResponse.json({ ok: false, db: "unreachable", ...commit() }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ ok: true, db: "ok", ...commit() }, { headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ ok: true, ...commit() }, { headers: { "Cache-Control": "no-store" } });
}
