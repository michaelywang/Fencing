import Link from "next/link";
import { EventCardBody, cardFrameClass } from "@/components/calendar/EventCard";
import type { ViewEvent } from "@/lib/view";

export function PublicEventCard({ event, dense }: { event: ViewEvent; dense?: boolean }) {
  return (
    <Link href={`/e/${event.id}`} className={cardFrameClass(event)}>
      <EventCardBody event={event} dense={dense} />
    </Link>
  );
}
