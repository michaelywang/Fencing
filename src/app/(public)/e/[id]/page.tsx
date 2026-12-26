import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { EventSummary } from "@/components/plan/EventSummary";
import { PracticePlan } from "@/components/plan/PracticePlan";
import { Card } from "@/components/ui";
import { getPublicEvent, getPublicMeta } from "@/server/services/public";
import { PracticeDetails, PracticeHeader, PracticeNotices } from "@/components/plan/PracticeHeader";
import { PrintButton } from "@/components/hub/PrintButton";
import { fromPublic } from "@/lib/view";
import { MeetView } from "@/components/hub/MeetView";
import { PostView } from "@/components/hub/PostView";
import { textLinkClass } from "@/components/hub/bits";
import { displayTitle } from "@/lib/practice";
import { isCompetition } from "@/lib/meets";
import { getEventResults, getPublicPosts, getPublicSection } from "@/server/services/publicHub";
import { PLAN_KINDS } from "@/lib/constants";
import { WEAPON_PREF_COOKIE, parseWeaponFilter } from "@/lib/weapons";
import { formatDateMedium, startOfWeek, todayInTimeZone } from "@/lib/dates";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const e = await getPublicEvent(id);
  return { title: e ? `${displayTitle(fromPublic(e))} — ${formatDateMedium(e.date)}` : "Not found" };
}

export default async function PublicEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const published = await getPublicEvent(id);
  if (!published) notFound();
  const event = fromPublic(published);
  const weapon = parseWeaponFilter((await cookies()).get(WEAPON_PREF_COOKIE)?.value);
  const isPlan = PLAN_KINDS.includes(event.kind);
  const meta = await getPublicMeta();
  const today = todayInTimeZone(meta.timezone);
  const isMeet = isCompetition(event);
  const [posts, results, checklist] = await Promise.all([
    getPublicPosts(meta.timezone, { eventId: event.id }),
    isMeet ? getEventResults(event.id) : [],
    isMeet ? getPublicSection("guide", "meet-day-checklist") : null,
  ]);
  const linked = posts.length ? (
    <section className="space-y-3" aria-label="Posts about this event">
      {posts.map((p) => (
        <PostView key={p.id} post={p} timezone={meta.timezone} today={today} linkTitle hideEvent />
      ))}
    </section>
  ) : null;
  return (
    <div className="space-y-4">
      <nav className="no-print flex flex-wrap gap-x-4 gap-y-1 text-base" aria-label="Back">
        <Link className={textLinkClass} href="/schedule">
          ← Schedule
        </Link>
        <Link className={textLinkClass} href={`/week?d=${startOfWeek(event.date)}`}>
          Week of {formatDateMedium(startOfWeek(event.date))}
        </Link>
      </nav>
      {isMeet ? (
        <MeetView event={event} today={today} timezone={meta.timezone} posts={posts} results={results} checklist={checklist} />
      ) : isPlan ? (
        <>
          <PracticeHeader event={event} teamName={`${meta.teamName} · ${event.kind === "recovery" ? "Recovery day" : "Practice"}`} />
          <PracticeNotices event={event} />
          {linked}
          <section aria-labelledby="plan-heading" className="space-y-2">
            <h2 id="plan-heading" className="sr-only">
              Practice plan
            </h2>
            <PracticePlan event={event} initialWeapon={weapon} rememberWeapon />
          </section>
          <PracticeDetails event={event} />
          <div className="no-print">
            <PrintButton>Print this practice</PrintButton>
          </div>
        </>
      ) : (
        <>
          <Card className="p-3 sm:p-5">
            <EventSummary event={event} />
          </Card>
          {linked}
        </>
      )}
    </div>
  );
}
