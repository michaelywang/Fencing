import { ResultsPage } from "@/components/coach/ResultsPage";
import { nowTimeInTimeZone, todayInTimeZone } from "@/lib/dates";
import { requireCoachPage } from "@/server/http";
import { listResultEvents } from "@/server/services/results";
import { getSettings } from "@/server/services/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Results" };

export default async function Page() {
  await requireCoachPage();
  const { timezone } = await getSettings();
  return <ResultsPage events={await listResultEvents(todayInTimeZone(timezone), nowTimeInTimeZone(timezone))} />;
}
