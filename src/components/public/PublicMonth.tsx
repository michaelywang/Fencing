"use client";

import { MonthView } from "@/components/calendar/MonthView";
import type { PhaseLite } from "@/components/calendar/phases";
import type { ViewEvent } from "@/lib/view";
import { PublicEventCard } from "./PublicCards";

export function PublicMonth(props: { year: number; month: number; today: string; events: ViewEvent[]; phases: PhaseLite[] }) {
  return <MonthView {...props} renderCard={(e, { dense }) => <PublicEventCard event={e} dense={dense} />} />;
}
