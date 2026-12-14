import type { NextRequest } from "next/server";
import { getPublicEvents } from "@/server/services/public";
import { getSettings } from "@/server/services/settings";
import { appUrlFrom } from "@/server/http";
import { addDays, todayInTimeZone } from "@/lib/dates";
import { buildIcs } from "@/lib/icsFeed";

/**
 * Public calendar subscription (webcal/ICS) of PUBLISHED events only:
 * about 3 months back and 10 months ahead. `?only=meets` limits it to
 * meets and tournaments.
 */
export async function GET(req: NextRequest) {
  const settings = await getSettings();
  const today = todayInTimeZone(settings.timezone);
  const meetsOnly = req.nextUrl.searchParams.get("only") === "meets";
  const all = await getPublicEvents(addDays(today, -90), addDays(today, 300));
  const events = meetsOnly ? all.filter((e) => e.kind === "meet" || e.kind === "tournament") : all;
  const body = buildIcs(events, {
    calendarName: meetsOnly ? `${settings.shortName} meets` : settings.teamName,
    baseUrl: appUrlFrom(req.headers, req.url),
    timezone: settings.timezone,
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${meetsOnly ? "gl-fencing-meets" : "gl-fencing"}.ics"`,
      "Cache-Control": "no-cache",
    },
  });
}
