import { CurriculumPage } from "@/components/coach/CurriculumPage";
import { pageTrack } from "@/server/pageTrack";
import { listEvents } from "@/server/services/events";
import { getCurriculum } from "@/server/services/curriculum";
import { getSettings } from "@/server/services/settings";
import { listSeasons } from "@/server/services/library";
import { computeTallies } from "@/lib/curriculum";
import { addDays, diffDays, todayInTimeZone } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const metadata = { title: "Curriculum" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ws = await pageTrack("/coach/curriculum", await searchParams);
  const settings = await getSettings();
  const today = todayInTimeZone(settings.timezone);
  let tallies = null;
  if (ws) {
    const season = (await listSeasons()).find((s) => s.id === ws.season.id);
    if (season) {
      const end = diffDays(season.startDate, season.endDate) > 390 ? addDays(season.startDate, 390) : season.endDate;
      const events = await listEvents({ trackId: ws.track.id, from: season.startDate, to: end });
      tallies = computeTallies(events, await getCurriculum(), today);
    }
  }
  return <CurriculumPage trackId={ws?.track.id ?? null} trackName={ws?.track.name ?? null} today={today} tallies={tallies} />;
}
