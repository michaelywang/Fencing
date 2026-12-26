import { cx } from "@/components/ui";
import { formatMonthDay } from "@/lib/dates";
import type { WeekRow } from "@/lib/exercises";
import { ThemeSwatch } from "./ThemeBar";

/** Exercises per theme, week by week. An empty stretch shows what hasn't come back in a while. */
export function ThemeWeeks({ rows, weeks, today, weekHref }: { rows: readonly WeekRow[]; weeks: readonly string[]; today: string; weekHref: (monday: string) => string }) {
  const max = Math.max(1, ...rows.flatMap((r) => r.counts));
  const now = weeks.filter((w) => w <= today).length - 1;
  return (
    <div className="relative overflow-x-auto rounded-lg border border-slate-200 bg-white p-3" data-testid="theme-weeks">
      <table className="border-separate border-spacing-[3px] text-sm">
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-10 bg-white pr-3 text-left font-semibold text-slate-700">
              Theme
            </th>
            {weeks.map((w, i) => (
              <th key={w} scope="col" className="min-w-10 px-0.5 text-center text-xs font-semibold">
                <a href={weekHref(w)} className={cx("whitespace-nowrap hover:underline", i === now ? "text-gl-red" : "text-slate-600")}>
                  {formatMonthDay(w)}
                </a>
              </th>
            ))}
            <th scope="col" className="px-2 text-right font-semibold text-slate-700">
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.theme.key}>
              <th scope="row" className="sticky left-0 z-10 bg-white pr-3 text-left font-medium text-slate-900">
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <ThemeSwatch color={r.theme.color} />
                  {r.theme.name}
                </span>
              </th>
              {r.counts.map((n, i) => (
                <td key={weeks[i]} className="keep-color h-7 rounded text-center font-semibold tabular-nums text-slate-900" style={{ background: n ? `color-mix(in srgb, ${r.theme.color} ${Math.round(14 + (n / max) * 36)}%, white)` : "#f1f5f9" }}>
                  {n || <span className="sr-only">0</span>}
                </td>
              ))}
              <td className="px-2 text-right font-bold tabular-nums text-slate-900">{r.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
