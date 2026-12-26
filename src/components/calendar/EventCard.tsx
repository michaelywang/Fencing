import { CanceledBadge, DemoBadge, EventTypeBadge, KIND_BORDER, PublicationBadge, TentativeBadge } from "@/components/badges";
import { ThemeBar } from "@/components/plan/ThemeBar";
import { cx } from "@/components/ui";
import { formatClock } from "@/lib/dates";
import { displayTitle } from "@/lib/practice";
import type { ViewEvent } from "@/lib/view";

/** Compact calendar card: time, type, title, the theme colors of a practice and, for coaches, whether it is published. */
export function EventCardBody({ event, showStatus, dense }: { event: ViewEvent; showStatus?: boolean; dense?: boolean }) {
  const canceled = event.status === "canceled";
  const title = displayTitle(event);
  return (
    <span className="block min-w-0">
      <span className="flex flex-wrap items-center gap-1">
        <span className="text-xs font-bold text-slate-900">{event.startTime ? formatClock(event.startTime, { compact: true }) : "All day"}</span>
        <EventTypeBadge kind={event.kind} compact />
        {canceled ? <CanceledBadge /> : null}
        {event.confirmation === "tentative" ? <TentativeBadge /> : null}
        {event.notice && !canceled ? (
          <span className="rounded bg-amber-200 px-1 text-[10px] font-bold uppercase text-amber-950" title={event.notice.text}>
            Updated
          </span>
        ) : null}
        {showStatus && event.publication ? <PublicationBadge state={event.publication} /> : null}
        {event.isDemo && !dense ? <DemoBadge /> : null}
      </span>
      <span className={cx("mt-0.5 block text-sm font-semibold leading-tight text-slate-900", dense ? "line-clamp-1" : "line-clamp-2", canceled && "line-through")}>{title}</span>
      {event.meet?.busDepart && !canceled ? <span className="block text-xs text-slate-700">Bus {formatClock(event.meet.busDepart, { compact: true })}</span> : null}
      {event.mix?.length && !canceled ? <ThemeBar mix={event.mix} className="mb-0.5 mt-1.5 h-1.5" /> : null}
    </span>
  );
}

export function cardFrameClass(event: ViewEvent, selected?: boolean) {
  return cx(
    "block w-full rounded-md border border-l-4 bg-white px-1.5 py-1 text-left shadow-sm transition-shadow hover:shadow",
    KIND_BORDER[event.kind],
    event.confirmation === "tentative" ? "border-dashed border-slate-400" : "border-slate-200",
    event.status === "canceled" && "bg-slate-50 opacity-80",
    event.publication === "draft" && "bg-[repeating-linear-gradient(135deg,#fff,#fff_8px,#f8fafc_8px,#f8fafc_16px)]",
    selected && "ring-2 ring-gl-blue",
  );
}
