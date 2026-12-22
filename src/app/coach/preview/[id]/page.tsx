import { notFound, redirect } from "next/navigation";
import { EventSummary } from "@/components/plan/EventSummary";
import { PracticePlan } from "@/components/plan/PracticePlan";
import { Card } from "@/components/ui";
import { getEvent } from "@/server/services/events";
import { getLocation, getSettings } from "@/server/services/settings";
import { toPublicEvent } from "@/lib/projection";
import { fromPublic } from "@/lib/view";
import { MeetView } from "@/components/hub/MeetView";
import { todayInTimeZone } from "@/lib/dates";
import { isCompetition } from "@/lib/meets";
import { getEventResults, getPublicPosts, getPublicSection } from "@/server/services/publicHub";
import { PLAN_KINDS } from "@/lib/constants";
import { PreviewBanner } from "@/components/coach/PreviewBanner";
import { PracticeDetails, PracticeHeader } from "@/components/plan/PracticeHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Preview" };

/**
 * Renders the CURRENT working copy through the exact same public projection
 * and components students use — i.e. what they will see once it is published.
 */
export default async function PreviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const rec = await getEvent(id);
  if (!rec) notFound();
  if ((await searchParams).track !== rec.trackId) redirect(`/coach/preview/${id}?track=${rec.trackId}`);
  const settings = await getSettings();
  const loc = rec.locationId ? await getLocation(rec.locationId) : null;
  const pub = toPublicEvent(rec, {
    id: rec.logicalId,
    timezone: rec.timezone,
    location: loc ? { name: loc.name, shortName: loc.shortName, address: loc.address } : null,
    showCoachNames: settings.showCoachNamesPublicly,
    publishedAt: new Date().toISOString(),
  });
  const event = fromPublic(pub);
  const isMeet = isCompetition(event);
  const [posts, results, checklist] = isMeet
    ? await Promise.all([getPublicPosts(settings.timezone, { eventId: event.id }), getEventResults(event.id), getPublicSection("guide", "meet-day-checklist")])
    : [[], [], null];
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PreviewBanner publication={rec.publication} eventId={rec.id} trackId={rec.trackId} />
      {isMeet ? (
        <MeetView event={event} today={todayInTimeZone(settings.timezone)} timezone={settings.timezone} posts={posts} results={results} checklist={checklist} />
      ) : PLAN_KINDS.includes(event.kind) ? (
        <>
          <PracticeHeader event={event} teamName={settings.teamName} />
          <Card className="p-3 sm:p-4">
            <EventSummary event={event} hideBasics part="notices" />
          </Card>
          <PracticePlan event={event} />
          <PracticeDetails event={event} />
        </>
      ) : (
        <Card className="p-3 sm:p-5">
          <EventSummary event={event} />
        </Card>
      )}
    </div>
  );
}
