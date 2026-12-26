import { NextResponse } from "next/server";
import { apiRoute } from "@/server/http";
import { uuidOrThrow } from "@/server/apiInput";
import { audit } from "@/server/audit";
import { getDb } from "@/server/db";
import { getCurriculum } from "@/server/services/curriculum";
import { listTrackEvents } from "@/server/services/events";
import { getSettings } from "@/server/services/settings";
import { csvDownload } from "@/lib/csv";
import { todayInTimeZone } from "@/lib/dates";
import { logCsv } from "@/lib/practiceLog";

/** Coach-only spreadsheet of a track's practices, drafts and private notes included. `?when=held` stops at today. */
export const GET = apiRoute("coach", async ({ req, user }) => {
  const q = req.nextUrl.searchParams;
  const trackId = uuidOrThrow(q.get("track"), "track");
  const today = todayInTimeZone((await getSettings()).timezone);
  const events = (await listTrackEvents(trackId)).filter((e) => q.get("when") !== "held" || e.date <= today);
  const { body, headers } = csvDownload(logCsv(events, await getCurriculum()), `gl-fencing-practice-log-${today}.csv`);
  await audit(getDb(), user.id, "practice_log.downloaded", { trackId, practices: events.length });
  return new NextResponse(body, { headers });
});
