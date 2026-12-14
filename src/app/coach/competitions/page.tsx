import { desc, isNotNull } from "drizzle-orm";
import { CompetitionsPage } from "@/components/coach/CompetitionsPage";
import { NoWorkspace } from "@/components/coach/NoWorkspace";
import { pageTrack } from "@/server/pageTrack";
import { competitionStatus } from "@/server/services/competitions";
import { listEvents } from "@/server/services/events";
import { getSettings, listLocations } from "@/server/services/settings";
import { getDb } from "@/server/db";
import { competitionSyncRuns } from "@/server/db/schema";
import { addDays, todayInTimeZone } from "@/lib/dates";
import { COMPETITION_KINDS } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Competitions" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ws = await pageTrack("/coach/competitions", await searchParams);
  if (!ws) return <NoWorkspace />;
  const settings = await getSettings();
  const today = todayInTimeZone(settings.timezone);
  const [status, records, locations, lastWithSummary] = await Promise.all([
    competitionStatus(),
    listEvents({ trackId: ws.track.id, from: addDays(today, -14), to: addDays(today, 300) }),
    listLocations({ includeArchived: true }),
    getDb().select().from(competitionSyncRuns).where(isNotNull(competitionSyncRuns.summary)).orderBy(desc(competitionSyncRuns.startedAt)).limit(1),
  ]);
  const comps = records
    .filter((r) => COMPETITION_KINDS.includes(r.kind))
    .map((r) => {
      const loc = r.locationId ? locations.find((l) => l.id === r.locationId) : null;
      const item = status.items.find((i) => i.logicalId === r.logicalId) ?? null;
      return {
        id: r.id,
        logicalId: r.logicalId,
        date: r.date,
        startTime: r.startTime,
        kind: r.kind,
        title: r.title,
        status: r.status,
        publication: r.publication,
        opponent: r.meet?.opponent ?? "",
        homeAway: r.meet?.homeAway ?? null,
        busDepart: r.meet?.busDepart ?? null,
        teams: r.meet?.teams ?? "both",
        venue: loc ? loc.name : r.locationNote,
        official: item ? { url: item.source.url, busDepart: item.source.busDepart, startTime: item.source.startTime, missingSince: item.missingSince } : null,
      };
    });
  return (
    <CompetitionsPage
      trackId={ws.track.id}
      trackName={ws.track.name}
      today={today}
      status={{ sourceUrl: status.sourceUrl, autoPublish: status.autoPublish, lastRun: status.lastRun, lastSuccess: status.lastSuccess, runs: status.runs, cronSecretConfigured: status.cronSecretConfigured }}
      lastSummary={lastWithSummary[0]?.summary ?? null}
      lastSummaryAt={lastWithSummary[0]?.startedAt ?? null}
      competitions={comps}
    />
  );
}
