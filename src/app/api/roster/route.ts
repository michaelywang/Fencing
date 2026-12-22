import { apiRoute, readJson } from "@/server/http";
import { NextResponse } from "next/server";
import type { Body } from "@/server/apiInput";
import { rosterCsv } from "@/lib/hub/roster";
import { addFencer, getRoster } from "@/server/services/roster";

/** Coach-only. `?format=csv` downloads the list. */
export const GET = apiRoute("coach", async ({ req }) => {
  const roster = await getRoster(req.nextUrl.searchParams.get("season") ?? "");
  if (req.nextUrl.searchParams.get("format") !== "csv") return { roster };
  return new NextResponse("\uFEFF" + rosterCsv(roster.fencers), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="gl-fencing-roster.csv"' },
  });
});
export const POST = apiRoute("coach", async ({ req, user }) => {
  const body = await readJson<Body>(req);
  return { fencer: await addFencer(user, body.seasonId, body.fencer) };
});
