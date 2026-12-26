import { apiRoute, readJson } from "@/server/http";
import { NextResponse } from "next/server";
import type { Body } from "@/server/apiInput";
import { csvDownload } from "@/lib/csv";
import { rosterCsv } from "@/lib/hub/roster";
import { addFencer, getRoster } from "@/server/services/roster";

/** Coach-only. `?format=csv` downloads the list. */
export const GET = apiRoute("coach", async ({ req }) => {
  const roster = await getRoster(req.nextUrl.searchParams.get("season") ?? "");
  if (req.nextUrl.searchParams.get("format") !== "csv") return { roster };
  const { body, headers } = csvDownload(rosterCsv(roster.fencers), "gl-fencing-roster.csv");
  return new NextResponse(body, { headers });
});
export const POST = apiRoute("coach", async ({ req, user }) => {
  const body = await readJson<Body>(req);
  return { fencer: await addFencer(user, body.seasonId, body.fencer) };
});
