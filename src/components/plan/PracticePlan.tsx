"use client";

import { useMemo, useState } from "react";
import { addMinutesToTime, formatClock, formatDuration, formatElapsed } from "@/lib/dates";
import { analyzePractice } from "@/lib/timeline";
import { layoutPlan, blockStyle, type Merged, type PlanItem, type SquadItem, type TogetherItem } from "@/lib/planLayout";
import { computeTally } from "@/lib/curriculum";
import { doseLabel } from "@/lib/drillText";
import { youTubeId } from "@/lib/text";
import { WEAPONS, WEAPON_LABEL, type Weapon, type WeaponFilter } from "@/lib/weapons";
import type { ViewBlock, ViewEvent } from "@/lib/view";
import { RichText, ExternalLink } from "@/components/RichText";
import { ThemeChip } from "@/components/curriculum/ThemeDot";
import { useCurriculum } from "@/components/CurriculumContext";
import { mediaUrl } from "@/components/media/upload";
import { cx } from "@/components/ui";
import { WeaponFilterControl, useWeaponPreference } from "./WeaponFilter";

interface Props {
  event: ViewEvent;
  initialWeapon?: WeaponFilter;
  /** Persist the weapon choice on this device (public pages). */
  rememberWeapon?: boolean;
  /** Coach views: show private block notes, done/skipped and timing checks. */
  coachView?: boolean;
  /** @deprecated kept for older callers; every drill is shown in full now. */
  sectionsOpen?: boolean;
}

type B = ViewBlock;

function clock(event: ViewEvent, minutes: number, compact = false) {
  return event.startTime ? formatClock(addMinutesToTime(event.startTime, minutes), { compact }) : `+${formatElapsed(minutes)}`;
}

const SQUAD_BG: Record<Weapon, { solid: string; soft: string; border: string; ink: string; on: string }> = {
  foil: { solid: "bg-foil", soft: "bg-foil-soft", border: "border-foil", ink: "text-foil-ink", on: "on-foil" },
  epee: { solid: "bg-epee", soft: "bg-epee-soft", border: "border-epee", ink: "text-epee-ink", on: "on-epee" },
  saber: { solid: "bg-saber", soft: "bg-saber-soft", border: "border-saber", ink: "text-saber-ink", on: "on-saber" },
};

/**
 * The practice plan, laid out like a session sheet: a colored timeline, then
 * every activity in order with its time, who leads it, the dose (sets × reps)
 * and short bullet steps. Parallel squad work sits side by side per weapon.
 */
export function PracticePlan({ event, initialWeapon = "all", rememberWeapon, coachView }: Props) {
  const [prefWeapon, setPrefWeapon] = useWeaponPreference(initialWeapon, { refresh: Boolean(rememberWeapon) });
  const [localWeapon, setLocalWeapon] = useState<WeaponFilter>(initialWeapon);
  const weapon = rememberWeapon ? prefWeapon : localWeapon;
  const setWeapon = rememberWeapon ? setPrefWeapon : setLocalWeapon;

  const lanes = useMemo<Weapon[]>(() => (weapon === "all" ? [...WEAPONS] : [weapon]), [weapon]);
  const items = useMemo(() => layoutPlan(event.blocks, lanes), [event.blocks, lanes]);
  const timeline = useMemo(() => (coachView ? analyzePractice(event.blocks, event.targetMinutes, lanes) : null), [coachView, event.blocks, event.targetMinutes, lanes]);

  if (event.blocks.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-slate-300 bg-white px-3 py-4 text-sm text-slate-600">
        {event.status === "canceled"
          ? "No practice this day."
          : event.kind === "practice" || event.kind === "recovery"
            ? "The practice plan hasn't been posted yet."
            : "No practice plan for this event."}
      </p>
    );
  }
  const span = Math.max(1, event.targetMinutes, ...items.map((i) => i.end));

  return (
    <div className="@container space-y-3" data-testid="practice-plan">
      <div className="no-print flex flex-wrap items-center gap-2">
        <WeaponFilterControl value={weapon} onChange={setWeapon} label={rememberWeapon ? "My weapon" : "Weapon"} />
        {timeline ? (
          <span className="flex flex-wrap gap-1.5 text-xs" aria-label="Timing check">
            {lanes.map((w) => {
              const t = timeline.perWeapon[w];
              return (
                <span key={w} className={cx("rounded px-2 py-1 font-semibold", t.ok ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900")}>
                  {WEAPON_LABEL[w]}: {t.coveredMinutes}/{event.targetMinutes} min {t.ok ? "✓" : "⚠"}
                </span>
              );
            })}
          </span>
        ) : null}
      </div>
      {event.status === "canceled" ? (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-900">This practice is canceled. The plan below is kept for reference only.</p>
      ) : null}

      <TimelineBar items={items} span={span} event={event} lanes={lanes} />
      <ThemesToday event={event} weapon={weapon} />

      <ol className={cx("space-y-2.5", event.status === "canceled" && "opacity-60")}>
        {items.map((it) => (
          <li key={it.key} id={`seg-${it.key}`} className="scroll-mt-24">
            {it.type === "together" ? (
              <TogetherCard item={it} event={event} coachView={coachView} flagged={timeline?.flaggedBlockIds} />
            ) : (
              <SquadCard item={it} event={event} coachView={coachView} flagged={timeline?.flaggedBlockIds} />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Timeline bar
// ---------------------------------------------------------------------------
function squadGradient(lanes: readonly Weapon[]) {
  const n = lanes.length;
  const stops = lanes.map((w, i) => `var(--color-${w}) ${(i / n) * 100}% ${((i + 1) / n) * 100}%`);
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}

function itemLabel(it: PlanItem<B>) {
  return it.type === "together" ? it.block.title || blockStyle(it.block.category).label : "Squad drills";
}

function TimelineBar({ items, span, event, lanes }: { items: Array<PlanItem<B>>; span: number; event: ViewEvent; lanes: readonly Weapon[] }) {
  const pct = (m: number) => `${(m / span) * 100}%`;
  return (
    <nav aria-label="Practice timeline" className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Practice timeline</p>
        <p className="text-xs text-slate-500">
          {event.startTime ? `${clock(event, 0, true)} – ${clock(event, span, true)} · ` : ""}
          {formatDuration(span)}
        </p>
      </div>
      <div className="relative mt-1.5 h-11 overflow-hidden rounded-lg bg-slate-100">
        {items.map((it) => {
          const w = ((it.end - it.start) / span) * 100;
          const style = it.type === "together" ? { background: blockStyle(it.block.category).accent } : { backgroundImage: squadGradient(lanes) };
          const label = itemLabel(it);
          return (
            <a
              key={it.key}
              href={`#seg-${it.key}`}
              className="absolute inset-y-0 flex items-center overflow-hidden border-r-2 border-white px-1.5 text-[11px] font-bold leading-tight text-white hover:brightness-110"
              style={{ left: pct(it.start), width: pct(it.end - it.start), ...style, textShadow: "0 1px 2px rgba(0,0,0,.45)" }}
              title={`${clock(event, it.start)}–${clock(event, it.end)} · ${label}`}
            >
              {w >= 22 ? <span className="line-clamp-2">{label}</span> : w >= 8 ? <span className="hidden line-clamp-2 @2xl:block">{label}</span> : null}
              <span className="sr-only">{label}</span>
            </a>
          );
        })}
      </div>
      <div className="relative mt-0.5 h-4 text-[10px] tabular-nums text-slate-500" aria-hidden>
        {items
          .filter((it) => ((it.end - it.start) / span) * 100 >= 7)
          .map((it) => (
            <span key={it.key} className={cx("absolute", ((it.end - it.start) / span) * 100 < 16 && "hidden @2xl:inline")} style={{ left: pct(it.start) }}>
              {clock(event, it.start, true)}
            </span>
          ))}
      </div>
    </nav>
  );
}

/** "Themes today": which curriculum themes this practice works on, and how many drills each. */
function ThemesToday({ event, weapon }: { event: ViewEvent; weapon: WeaponFilter }) {
  const { curriculum } = useCurriculum();
  const [all, setAll] = useState(false);
  const rows = useMemo(() => {
    const t = computeTally([{ ...event, status: "scheduled" }], curriculum, { today: "0000-01-01", weapon });
    return t.lanes.flatMap((l) => l.themes).sort((a, b) => b.done + b.planned - (a.done + a.planned));
  }, [event, curriculum, weapon]);
  if (!rows.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Themes in this practice">
      <span className="mr-1 text-xs font-bold uppercase tracking-wide text-slate-500">Themes</span>
      {(all ? rows : rows.slice(0, 6)).map((r) => (
        <span key={r.themeId} className="inline-flex items-center gap-1">
          <ThemeChip themeId={r.themeId} />
          <span className="text-xs font-bold text-slate-700">×{r.done + r.planned}</span>
        </span>
      ))}
      {rows.length > 6 ? (
        <button type="button" className="text-xs font-semibold text-gl-blue underline" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? "Fewer" : `+${rows.length - 6} more`}
        </button>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------
function TimeColumn({ event, start, end }: { event: ViewEvent; start: number; end: number }) {
  return (
    <div className="flex flex-col items-start gap-0.5 px-2 py-3 @lg:px-3">
      <span className="text-sm font-extrabold tabular-nums leading-none text-slate-900 @lg:text-base">{clock(event, start, true)}</span>
      <span className="text-[11px] tabular-nums text-slate-600">to {clock(event, end, true)}</span>
      <span className="mt-1 rounded-full bg-white/80 px-1.5 py-0.5 text-[11px] font-bold text-slate-800 ring-1 ring-black/5">{end - start} min</span>
    </div>
  );
}

function TogetherCard({ item, event, coachView, flagged }: { item: TogetherItem<B>; event: ViewEvent; coachView?: boolean; flagged?: Set<string> }) {
  const b = item.block;
  const st = blockStyle(b.category);
  return (
    <article className="overflow-hidden rounded-xl border shadow-sm" style={{ background: st.bg, borderColor: `color-mix(in srgb, ${st.accent} 30%, transparent)` }} data-testid="plan-block">
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] @lg:grid-cols-[5.5rem_minmax(0,1fr)]">
        <TimeColumn event={event} start={item.start} end={item.end} />
        <div className="min-w-0 border-l-4 bg-white/45 p-3" style={{ borderColor: st.accent }}>
          <DrillBody block={b} coachView={coachView} flagged={flagged?.has(b.id)} who={item.who === "everyone" ? "Everyone" : b.lanes.length === 3 ? "All squads" : b.lanes.map((w) => WEAPON_LABEL[w]).join(" + ")} typeLabel={st.label} ink={st.ink} />
          <Alongside list={item.alongside} event={event} />
        </div>
      </div>
    </article>
  );
}

function SquadCard({ item, event, coachView, flagged }: { item: SquadItem<B>; event: ViewEvent; coachView?: boolean; flagged?: Set<string> }) {
  const n = item.lanes.length;
  const coachFor = (w: Weapon, blocks: Array<Merged<B>>) => event.coachAssignments?.[w]?.trim() || [...new Set(blocks.map((b) => b.coach.trim()).filter(Boolean))].join(", ");
  return (
    <article className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm" data-testid="squad-window">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-gl-blue px-3 py-2 text-white">
        <h3 className="text-base font-bold">{n > 1 ? "Weapon squad drills" : `${WEAPON_LABEL[item.lanes[0].weapon]} squad`}</h3>
        <span className="text-sm tabular-nums text-blue-100">
          {clock(event, item.start, true)} – {clock(event, item.end, true)}
        </span>
        <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 text-xs font-bold">{item.end - item.start} min</span>
      </header>
      <div className={cx("grid gap-2 p-2", n === 3 && "@3xl:grid-cols-3", n === 2 && "@xl:grid-cols-2")}>
        {item.lanes.map((l) => {
          const c = SQUAD_BG[l.weapon];
          const coach = coachFor(l.weapon, l.blocks);
          return (
            <section key={l.weapon} className={cx("overflow-hidden rounded-lg border-2", c.border, c.soft)} aria-label={`${WEAPON_LABEL[l.weapon]} squad`}>
              <header className={cx("flex flex-wrap items-baseline gap-x-2 px-2.5 py-1.5", c.solid, c.on)}>
                <span className="text-sm font-extrabold uppercase tracking-wide">{WEAPON_LABEL[l.weapon]}</span>
                {coach ? <span className="text-xs font-semibold opacity-90">Led by {coach}</span> : null}
              </header>
              {l.blocks.length === 0 ? <p className="px-2.5 py-2 text-sm text-slate-600">No drill listed for this time.</p> : null}
              <ol className="divide-y divide-black/10">
                {l.blocks.map((b) => (
                  <li key={b.id} className="px-2.5 py-2">
                    <p className={cx("text-[11px] font-bold tabular-nums", c.ink)}>
                      {clock(event, b.start, true)}–{clock(event, b.start + b.duration, true)} · {b.duration} min
                      {b.lanes.length > 1 ? <span className="font-semibold"> · with {b.lanes.filter((w) => w !== l.weapon).map((w) => WEAPON_LABEL[w]).join(" & ")}</span> : null}
                    </p>
                    <DrillBody block={b} coachView={coachView} flagged={flagged?.has(b.id)} compact hideCoach={Boolean(coach) && b.coach.trim() === coach} />
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
      {item.alongside.length ? (
        <div className="px-2 pb-2">
          <Alongside list={item.alongside} event={event} />
        </div>
      ) : null}
    </article>
  );
}

function Alongside({ list, event }: { list: Array<Merged<B>>; event: ViewEvent }) {
  if (!list.length) return null;
  return (
    <ul className="mt-2 space-y-1">
      {list.map((a) => (
        <li key={a.id} className="rounded-md border border-dashed border-slate-400 bg-white/70 px-2 py-1 text-sm">
          <span className="font-semibold text-slate-900">Alongside:</span> {a.title || "Activity"}{" "}
          <span className="text-slate-600">
            ({clock(event, a.start, true)}–{clock(event, a.start + a.duration, true)}
            {a.coach ? ` · ${a.coach}` : ""}
            {a.scope === "weapon" ? ` · ${a.lanes.map((w) => WEAPON_LABEL[w]).join(", ")}` : ""})
          </span>
          {a.summary ? <span className="block text-slate-700">{a.summary}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** One drill: title + dose, who leads it, theme, one-liner, bullet steps, cues, drawing/picture. */
function DrillBody({
  block: b,
  coachView,
  flagged,
  compact,
  who,
  typeLabel,
  ink,
  hideCoach,
}: {
  block: Merged<B>;
  coachView?: boolean;
  flagged?: boolean;
  compact?: boolean;
  who?: string;
  typeLabel?: string;
  ink?: string;
  hideCoach?: boolean;
}) {
  const dose = doseLabel(b);
  const meta = [typeLabel, who, !hideCoach && b.coach ? `Led by ${b.coach}` : "", b.station].filter(Boolean);
  const more = Boolean(b.objective || b.setup || b.partnerRoles || b.rotation || b.successCriteria || b.equipment.length || Object.values(b.variations).some(Boolean));
  const skipped = coachView && b.done === false;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
        <h4 className={cx("min-w-0 flex-1 font-bold leading-snug text-slate-900", compact ? "text-[15px]" : "text-base @lg:text-lg", skipped && "line-through")}>
          {b.title || "Activity"}
          {dose && dose.length <= 28 ? <span className="ml-2 inline-block whitespace-nowrap rounded-md bg-slate-900 px-1.5 py-0.5 align-middle text-[11px] font-bold text-white">{dose}</span> : null}
        </h4>
        {flagged ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">⚠ Overlap</span> : null}
        {coachView && b.done === true ? <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-900">✓ Done</span> : null}
        {skipped ? <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-bold text-slate-800">Skipped</span> : null}
      </div>
      {dose && dose.length > 28 ? <p className="inline-block max-w-full rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold leading-snug text-white">{dose}</p> : null}
      {meta.length ? (
        <p className="text-xs font-semibold" style={ink ? { color: ink } : undefined}>
          {meta.join(" · ")}
        </p>
      ) : null}
      <ThemeChip themeId={b.themeId} categoryId={b.categoryId} />
      {b.summary ? <p className="text-sm font-semibold text-slate-900">{b.summary}</p> : null}
      {b.steps.length ? (
        <ul className="ml-4 list-disc space-y-0.5 text-sm leading-snug text-slate-800 marker:text-slate-400">
          {b.steps.map((s, i) => (
            <li key={i}>
              <RichText text={s} className="inline" />
            </li>
          ))}
        </ul>
      ) : !b.summary && b.objective ? (
        <p className="text-sm text-slate-800">{b.objective}</p>
      ) : null}
      {b.cues.length ? (
        <ul className="flex flex-wrap gap-1" aria-label="Cues">
          {b.cues.map((c, i) => (
            <li key={i} className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-white">
              {c}
            </li>
          ))}
        </ul>
      ) : null}
      {b.diagram || b.imageId ? (
        <div className="flex flex-wrap items-start gap-2 pt-0.5">
          {b.diagram ? (
            <pre className="max-w-full overflow-x-auto rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-[12px] leading-[1.2] text-slate-800" aria-label="Drill diagram">
              {b.diagram}
            </pre>
          ) : null}
          {b.imageId ? (
            <a href={mediaUrl(b.imageId)} target="_blank" rel="noopener" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(b.imageId)} alt={`Diagram: ${b.title}`} loading="lazy" className="max-h-56 max-w-full rounded-lg border border-slate-200 bg-white object-contain" />
            </a>
          ) : null}
        </div>
      ) : null}
      {b.notes ? <RichText text={b.notes} className="text-sm italic text-slate-700" /> : null}
      {b.links.length ? (
        <ul className="flex flex-wrap gap-1.5 text-sm">
          {b.links.map((l, i) => (
            <li key={i}>
              {youTubeId(l.url) ? (
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-gl-blue hover:bg-slate-50">
                  ▶ {l.label || "Video"}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : (
                <ExternalLink href={l.url}>{l.label || l.url}</ExternalLink>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {more ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-semibold text-slate-600 hover:text-slate-900">More about this drill</summary>
          <dl className="mt-1 space-y-1 text-slate-800">
            {b.objective && (b.summary || b.steps.length) ? <Detail label="Goal" text={b.objective} /> : null}
            {b.setup ? <Detail label="Setup" text={b.setup} /> : null}
            {b.equipment.length ? <Detail label="Equipment" text={b.equipment.join(", ")} /> : null}
            {b.partnerRoles ? <Detail label="Partners" text={b.partnerRoles} /> : null}
            {b.rotation ? <Detail label="Rotation" text={b.rotation} /> : null}
            {b.successCriteria ? <Detail label="Success looks like" text={b.successCriteria} /> : null}
            {(["beginner", "experienced", "easier", "harder"] as const)
              .filter((k) => b.variations[k])
              .map((k) => (
                <Detail key={k} label={k === "beginner" ? "Beginners" : k === "experienced" ? "Experienced" : k === "easier" ? "Easier" : "Harder"} text={b.variations[k]} />
              ))}
          </dl>
        </details>
      ) : null}
      {coachView && b.privateNotes ? (
        <p className="rounded-md border border-dashed border-slate-400 bg-white/70 px-2 py-1 text-xs text-slate-800">
          <span className="font-bold">🔒 Coach note:</span> {b.privateNotes}
        </p>
      ) : null}
    </div>
  );
}

function Detail({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <dt className="inline text-xs font-bold uppercase tracking-wide text-slate-500">{label}: </dt>
      <dd className="inline">
        <RichText text={text} className="inline" />
      </dd>
    </div>
  );
}
