"use client";

import { useState } from "react";
import { useCurriculum } from "@/components/CurriculumContext";
import { THEME_WEAPON_LABEL, levelFor, type LaneTally, type Tallies, type ThemeTally as ThemeRow, type ThemeWeapon, type WeeklyMatrix } from "@/lib/curriculum";
import { formatMonthDay } from "@/lib/dates";
import { WEAPONS, WEAPON_LABEL, type WeaponFilter } from "@/lib/weapons";
import { cx } from "@/components/ui";
import { WeaponFilterControl } from "@/components/plan/WeaponFilter";

const LANE_STRIPE: Record<ThemeWeapon, string> = {
  all: "border-shared",
  foil: "border-foil",
  epee: "border-epee",
  saber: "border-saber",
};

export function WeaponChips({ value, onChange, label = "Weapon" }: { value: WeaponFilter; onChange: (w: WeaponFilter) => void; label?: string }) {
  return <WeaponFilterControl value={value} onChange={onChange} label={label} size="sm" />;
}

/** Done = solid, planned = striped; widths relative to `max`. */
function Bar({ done, planned, max, color, thin }: { done: number; planned: number; max: number; color: string; thin?: boolean }) {
  const pct = (n: number) => `${max > 0 ? Math.max(n > 0 ? 3 : 0, (n / max) * 100) : 0}%`;
  return (
    <span className={cx("flex w-full overflow-hidden rounded-full bg-slate-100", thin ? "h-1.5" : "h-2.5")} aria-hidden>
      <span style={{ width: pct(done), background: color }} />
      <span style={{ width: pct(planned), backgroundImage: `repeating-linear-gradient(135deg, ${color} 0 3px, transparent 3px 6px)`, opacity: 0.7 }} />
    </span>
  );
}

function countLabel(done: number, planned: number) {
  if (done && planned) return `${done} done · ${planned} planned`;
  if (planned) return `${planned} planned`;
  return `${done} done`;
}

/**
 * How the practices in a period add up by curriculum theme and category,
 * per weapon. Each drill counts once.
 */
export function ThemeTally({
  tallies,
  title,
  initialWeapon = "all",
  showUnmapped,
  emptyHint,
  onWeaponChange,
}: {
  tallies: Tallies;
  title: string;
  initialWeapon?: WeaponFilter;
  showUnmapped?: boolean;
  emptyHint?: string;
  onWeaponChange?: (w: WeaponFilter) => void;
}) {
  const { idx } = useCurriculum();
  const [weapon, setWeapon] = useState<WeaponFilter>(initialWeapon);
  const t = tallies[weapon];
  const max = Math.max(1, ...t.lanes.flatMap((l) => l.themes.map((x) => x.done + x.planned)));
  const ranked = t.lanes.flatMap((l) => l.themes).sort((a, b) => b.done + b.planned - (a.done + a.planned));
  const total = t.done + t.planned;
  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-3" aria-label={title} data-testid="theme-tally">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-bold text-slate-900">{title}</h2>
        <WeaponChips
          value={weapon}
          onChange={(w) => {
            setWeapon(w);
            onWeaponChange?.(w);
          }}
          label="Count drills for"
        />
      </div>
      <p className="text-sm text-slate-700">
        <strong className="text-slate-900">{total}</strong> drill{total === 1 ? "" : "s"} in curriculum themes{total ? ` (${countLabel(t.done, t.planned)})` : ""}
        {weapon !== "all" ? ` for ${WEAPON_LABEL[weapon]} fencers` : ""} across {t.practices} practice{t.practices === 1 ? "" : "s"}.
        <span className="ml-2 inline-flex items-center gap-1 text-xs text-slate-500">
          <span className="inline-block h-2 w-4 rounded-full bg-slate-500" /> done
          <span className="ml-2 inline-block h-2 w-4 rounded-full" style={{ backgroundImage: "repeating-linear-gradient(135deg, #64748b 0 3px, transparent 3px 6px)" }} /> planned
        </span>
      </p>
      {total === 0 ? <p className="text-sm text-slate-600">{emptyHint ?? "No drills mapped to themes in this period yet."}</p> : null}
      <div className="space-y-3">
        {t.lanes.map((lane) => (
          <LaneSection key={lane.lane} lane={lane} max={max} idx={idx} />
        ))}
      </div>
      {showUnmapped && t.unmapped.done + t.unmapped.planned > 0 ? (
        <p className="text-xs text-slate-600">
          + {t.unmapped.done + t.unmapped.planned} drill{t.unmapped.done + t.unmapped.planned === 1 ? "" : "s"} not mapped to a theme yet (set a theme on each drill, or use Curriculum → Suggest themes).
        </p>
      ) : null}
      {ranked.length > 1 ? (
        <div className="border-t border-slate-100 pt-2">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Tally</p>
          <ol className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm">
            {ranked.map((r) => {
              const th = idx.theme(r.themeId);
              return (
                <li key={r.themeId} className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: th?.color }} aria-hidden />
                  <span className="text-slate-800">{th?.name ?? "Theme"}</span>
                  <strong className="text-slate-900">{r.done + r.planned}</strong>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
    </section>
  );
}

function LaneSection({ lane, max, idx }: { lane: LaneTally; max: number; idx: ReturnType<typeof useCurriculum>["idx"] }) {
  return (
    <div className={cx("border-l-4 pl-2", LANE_STRIPE[lane.lane])}>
      <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
        {THEME_WEAPON_LABEL[lane.lane]} · {lane.done + lane.planned}
      </p>
      <ul className="mt-1 space-y-1">
        {lane.themes.map((r) => (
          <ThemeLine key={r.themeId} row={r} max={max} idx={idx} />
        ))}
      </ul>
    </div>
  );
}

function ThemeLine({ row, max, idx }: { row: ThemeRow; max: number; idx: ReturnType<typeof useCurriculum>["idx"] }) {
  const th = idx.theme(row.themeId);
  const color = th?.color ?? "#64748b";
  const hasCats = row.categories.some((c) => c.categoryId);
  const summary = (
    <span className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(10rem,16rem)_minmax(0,1fr)_auto]">
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="inline-block h-3 w-3 shrink-0 rounded-sm" style={{ background: color }} aria-hidden />
        <span className="truncate font-semibold text-slate-900">{th?.name ?? "Unknown theme"}</span>
      </span>
      <span className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
        <Bar done={row.done} planned={row.planned} max={max} color={color} />
      </span>
      <span className="text-right text-sm font-bold tabular-nums text-slate-900" title={countLabel(row.done, row.planned)}>
        {row.done + row.planned}
      </span>
    </span>
  );
  if (!hasCats) return <li className="text-sm">{summary}</li>;
  return (
    <li className="text-sm">
      <details>
        <summary className="rounded hover:bg-slate-50">{summary}</summary>
        <ul className="mb-1 ml-5 mt-1 space-y-0.5">
          {row.categories.map((c) => (
            <li key={c.categoryId ?? "none"} className="grid grid-cols-[minmax(0,1fr)_minmax(4rem,8rem)_auto] items-center gap-2 text-xs text-slate-700">
              <span className="truncate">{c.categoryId ? idx.category(c.categoryId)?.name : "(no category)"}</span>
              <Bar done={c.done} planned={c.planned} max={Math.max(1, row.done + row.planned)} color={color} thin />
              <span className="tabular-nums font-semibold">{c.done + c.planned}</span>
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

/**
 * Season progress: every active theme (including ones not practiced yet — the
 * gaps), drills done so far, the level that represents, and what is planned.
 */
export function SeasonProgress({ tallies, initialWeapon = "all" }: { tallies: Tallies; initialWeapon?: WeaponFilter }) {
  const { curriculum } = useCurriculum();
  const [weapon, setWeapon] = useState<WeaponFilter>(initialWeapon);
  const t = tallies[weapon];
  const lanes: ThemeWeapon[] = weapon === "all" ? ["all", ...WEAPONS] : ["all", weapon];
  const total = t.done + t.planned;
  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-3" aria-label="Season progress by theme" data-testid="season-progress">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-bold text-slate-900">Season progress by theme</h2>
        <WeaponChips value={weapon} onChange={setWeapon} label="Show progress for" />
      </div>
      <p className="text-sm text-slate-600">
        Each drill counts once. Levels grow with drills done:{" "}
        {[1, 5, 12, 25].map((n, i) => (
          <span key={n}>
            {i ? " → " : ""}
            {levelFor(n).name} ({n}+)
          </span>
        ))}
        . Themes with no drills yet are flagged as gaps.
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        {lanes.map((lane) => {
          const themes = curriculum.themes.filter((x) => !x.archived && x.weapon === lane).sort((a, b) => a.sortOrder - b.sortOrder);
          if (!themes.length) return null;
          const laneTally = t.lanes.find((l) => l.lane === lane);
          return (
            <div key={lane} className={cx("rounded-md border-l-4 bg-slate-50/60 p-2", LANE_STRIPE[lane])}>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">{THEME_WEAPON_LABEL[lane]}</p>
              <ul className="mt-1 space-y-2">
                {themes.map((th) => {
                  const row = laneTally?.themes.find((r) => r.themeId === th.id);
                  const done = row?.done ?? 0;
                  const planned = row?.planned ?? 0;
                  const lvl = levelFor(done);
                  const share = total ? Math.round(((done + planned) / total) * 100) : 0;
                  return (
                    <li key={th.id} className="text-sm">
                      <details>
                        <summary className="rounded hover:bg-white">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: th.color }} aria-hidden />
                            <span className="font-semibold text-slate-900">{th.name}</span>
                            <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: th.color }}>
                              {lvl.name}
                            </span>
                            {done + planned === 0 ? <span className="rounded bg-red-100 px-1.5 text-[11px] font-bold text-red-900">Gap</span> : share < 5 ? <span className="rounded bg-amber-100 px-1.5 text-[11px] font-bold text-amber-950">Light</span> : null}
                            <span className="ml-auto text-xs tabular-nums text-slate-700">
                              {done} done{planned ? ` · ${planned} planned` : ""} · {share}%
                            </span>
                          </span>
                          <span className="mt-1 block">
                            <Bar done={lvl.progress * 100} planned={0} max={100} color={th.color} />
                          </span>
                          <span className="block text-[11px] text-slate-500">{lvl.next ? `${lvl.next.remaining} more drill${lvl.next.remaining === 1 ? "" : "s"} to ${lvl.next.name}` : "Top level reached"}</span>
                        </summary>
                        <ul className="ml-5 mt-1 space-y-0.5">
                          {th.categories
                            .filter((c) => !c.archived)
                            .map((c) => {
                              const cr = row?.categories.find((x) => x.categoryId === c.id);
                              const n = (cr?.done ?? 0) + (cr?.planned ?? 0);
                              return (
                                <li key={c.id} className="flex items-center gap-2 text-xs text-slate-700">
                                  <span className="truncate">{c.name}</span>
                                  <span className={cx("ml-auto tabular-nums font-semibold", n === 0 && "text-red-700")}>{n}</span>
                                </li>
                              );
                            })}
                        </ul>
                      </details>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Themes × weeks: how many drills each theme got each week. Empty runs show
 * where a concept is not being reinforced.
 */
export function ThemeHeatmap({ matrix, today, initialWeapon = "all", weekHrefPrefix }: { matrix: WeeklyMatrix; today: string; initialWeapon?: WeaponFilter; /** Link each week: prefix + Monday date. */ weekHrefPrefix?: string }) {
  const { idx } = useCurriculum();
  const [weapon, setWeapon] = useState<WeaponFilter>(initialWeapon);
  const rows = matrix.rows[weapon];
  const max = Math.max(1, ...rows.flatMap((r) => r.counts));
  if (!matrix.weeks.length || !rows.length) return null;
  const currentIdx = matrix.weeks.findIndex((w, i) => w <= today && (matrix.weeks[i + 1] ?? "9999-12-31") > today);
  let lastLane: ThemeWeapon | null = null;
  return (
    <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-3" aria-label="Drills per theme, week by week" data-testid="theme-heatmap">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-base font-bold text-slate-900">Week by week, by theme</h2>
        <WeaponChips value={weapon} onChange={setWeapon} label="Show weeks for" />
      </div>
      <p className="text-xs text-slate-600">Each square is one week; the number is how many drills worked on that theme. Blank runs are weeks without reinforcement.</p>
      <div className="overflow-x-auto">
        <table className="border-separate border-spacing-[3px] text-xs">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 min-w-[10rem] bg-white pr-2 text-left font-semibold text-slate-600">
                Theme
              </th>
              {matrix.weeks.map((w, i) => (
                <th key={w} scope="col" className={cx("min-w-[2.25rem] px-0.5 text-center font-semibold", i === currentIdx ? "text-gl-red" : "text-slate-500")}>
                  {weekHrefPrefix ? (
                    <a href={`${weekHrefPrefix}${w}`} className="hover:underline" title={`Week of ${formatMonthDay(w)}`}>
                      {formatMonthDay(w).replace(/^(\w{3})\w* /, "$1 ")}
                    </a>
                  ) : (
                    formatMonthDay(w)
                  )}
                </th>
              ))}
              <th scope="col" className="px-1 text-right font-semibold text-slate-600">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const th = idx.theme(r.themeId);
              const color = th?.color ?? "#64748b";
              const laneHeader = r.lane !== lastLane;
              lastLane = r.lane;
              return [
                laneHeader ? (
                  <tr key={`lane-${r.lane}`}>
                    <th colSpan={matrix.weeks.length + 2} scope="colgroup" className={cx("sticky left-0 border-l-4 bg-white pl-1.5 pt-1.5 text-left text-[11px] font-bold uppercase tracking-wide text-slate-600", LANE_STRIPE[r.lane])}>
                      {THEME_WEAPON_LABEL[r.lane]}
                    </th>
                  </tr>
                ) : null,
                <tr key={r.themeId}>
                  <th scope="row" className="sticky left-0 z-10 max-w-[14rem] truncate bg-white pr-2 text-left font-medium text-slate-800">
                    <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: color }} aria-hidden />
                    {th?.name ?? "Theme"}
                  </th>
                  {r.counts.map((n, i) => (
                    <td
                      key={i}
                      className={cx("h-7 rounded text-center tabular-nums", n ? "font-bold" : "text-transparent", i === currentIdx && "ring-1 ring-gl-red")}
                      style={{
                        background: n ? `color-mix(in srgb, ${color} ${Math.round(18 + (n / max) * 72)}%, white)` : "#f1f5f9",
                        color: n ? (n / max > 0.45 ? "#fff" : "#0f172a") : undefined,
                      }}
                      title={`${th?.name ?? "Theme"}, week of ${formatMonthDay(matrix.weeks[i])}: ${n} drill${n === 1 ? "" : "s"}`}
                    >
                      {n || "·"}
                    </td>
                  ))}
                  <td className={cx("px-1 text-right font-bold tabular-nums", r.total === 0 ? "text-red-700" : "text-slate-900")}>{r.total || "Gap"}</td>
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
