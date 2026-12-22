import { cx } from "@/components/ui";
import { meetTimes } from "@/lib/meets";
import type { ViewEvent } from "@/lib/view";

/** The scoreboard-style times of a meet: Report, Bus leaves, Start, Back at GL. */
export function MeetTimes({ event, showReminder }: { event: ViewEvent; showReminder?: boolean }) {
  const times = meetTimes(event);
  return (
    <div>
      <dl className={cx("grid gap-px overflow-hidden rounded-lg bg-white/25", times.length === 4 ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2")} data-testid="meet-times">
        {times.map((t) => (
          <div key={t.key} className="bg-gl-blue-dark px-3 py-3 sm:px-4">
            <dt className="text-sm font-semibold text-blue-100">{t.label}</dt>
            <dd className={cx("font-display font-bold leading-none", t.value ? "mt-1 text-[2rem] sm:text-4xl" : "mt-2 text-xl text-blue-100")}>{t.value ?? "Not posted yet"}</dd>
          </div>
        ))}
      </dl>
      {showReminder && times.some((t) => t.key === "back") ? <p className="mt-2 text-sm text-blue-50">Check here again before you leave for pickup.</p> : null}
    </div>
  );
}
