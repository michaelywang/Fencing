import type { ReactNode } from "react";
import { WeaponTag } from "@/components/badges";
import { ExternalLink } from "@/components/RichText";
import { cx } from "@/components/ui";
import { readableOn } from "@/lib/appearance";
import type { ExerciseText } from "@/lib/exercises";
import { youTubeId } from "@/lib/text";
import type { Weapon } from "@/lib/weapons";

export interface ExerciseRow extends ExerciseText {
  id: string;
  /** Empty or missing = everyone. */
  weapons?: readonly Weapon[];
  // coach views only
  done?: boolean | null;
  privateNotes?: string;
}

export interface ExerciseGroup {
  /** Subcategory or step shown above its exercises. */
  heading: string | null;
  rows: readonly ExerciseRow[];
}

const BIG = "font-display text-2xl font-bold leading-none tabular-nums";
/** A number, or a range, with its unit: "30 sec", "8–10 each side", "45s". */
const COUNTED = /^(\d+(?:[–.,:/]\d+)*)(\s+\p{L}.*|[^\d\s]*)$/u;

/** Sets or reps: the number as a big numeral, its unit small beside it. */
function Dose({ value, footnote }: { value: string; footnote?: boolean }) {
  const m = COUNTED.exec(value);
  // The mark for the footnote, where that sits under the description.
  const mark = footnote ? (
    <span aria-hidden className="@xl:hidden">
      *
    </span>
  ) : null;
  if (!m)
    return (
      <span className={value.length <= 5 ? BIG : "text-sm font-bold leading-snug"}>
        {value}
        {mark}
      </span>
    );
  return (
    <span className="text-sm font-bold leading-snug">
      <span className={BIG}>
        {m[1]}
        {m[2] ? null : mark}
      </span>
      {m[2]}
      {m[2] ? mark : null}
    </span>
  );
}

const isCounted = (groups: readonly ExerciseGroup[]) => groups.some((g) => g.rows.some((r) => r.sets || r.reps || r.repsNote));

/**
 * Exercises with their sets and reps under one colored heading. Practices and
 * the Injury Care pages both use it, so an exercise always looks the same. The
 * layout follows the width of the table, not the screen: in a narrow place the
 * footnote moves under the description.
 */
export function ExerciseTable({ id, title, color, groups, headingLevel = 3, aside }: { id?: string; title: string; color: string; groups: readonly ExerciseGroup[]; headingLevel?: 2 | 3 | 4; aside?: ReactNode }) {
  if (!groups.some((g) => g.rows.length)) return null;
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  return (
    <section id={id} className="@container overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm print:break-inside-avoid print:shadow-none" aria-label={title} data-testid="exercise-table">
      <ExerciseRows
        color={color}
        groups={groups}
        head={
          <>
            <H className="font-display text-xl font-bold uppercase leading-tight tracking-tight @xl:text-2xl">{title}</H>
            {aside}
          </>
        }
      />
    </section>
  );
}

/** The table itself. Without a heading of its own (`head`), the column titles sit in a light bar. Needs a parent with `@container`. */
export function ExerciseRows({ color, groups, head }: { color: string; groups: readonly ExerciseGroup[]; head?: ReactNode }) {
  const counted = isCounted(groups);
  const span = counted ? 3 : 1;
  return (
    <table className="w-full table-fixed border-collapse text-left">
      {counted ? (
        <colgroup>
          <col />
          <col className="w-14 @xl:w-24" />
          <col className="w-[4.75rem] @xl:w-56" />
        </colgroup>
      ) : null}
      {head || counted ? (
        <thead>
          <tr className={head ? "keep-color" : "border-y border-slate-200 bg-slate-50 text-slate-700"} style={head ? { background: color, color: readableOn(color) } : undefined}>
            <th scope="col" className={cx("px-3 @xl:px-4", head ? "py-2" : "py-1 text-sm font-bold")}>
              {head ?? "Exercise"}
            </th>
            {counted ? (
              <>
                <th scope="col" className={cx("px-1 text-center align-bottom text-sm font-bold", head ? "py-2" : "py-1")}>
                  Sets
                </th>
                <th scope="col" className={cx("pl-1 pr-2 text-center align-bottom text-sm font-bold @xl:px-4 @xl:text-left", head ? "py-2" : "py-1")}>
                  Reps
                </th>
              </>
            ) : null}
          </tr>
        </thead>
      ) : null}
      {groups.map((g, i) =>
        g.rows.length ? (
          <tbody key={`${g.heading ?? ""}-${i}`} className="border-t border-slate-200 first-of-type:border-t-0">
            {g.heading ? (
              <tr>
                <th scope="rowgroup" colSpan={span} className="keep-color px-3 py-1.5 text-sm font-bold text-slate-800 @xl:px-4" style={{ background: `color-mix(in srgb, ${color} 10%, white)` }}>
                  {g.heading}
                </th>
              </tr>
            ) : null}
            {g.rows.map((r) => (
              <Row key={r.id} row={r} counted={counted} />
            ))}
          </tbody>
        ) : null,
      )}
    </table>
  );
}

function Row({ row: r, counted }: { row: ExerciseRow; counted: boolean }) {
  const skipped = r.done === false;
  return (
    <tr className="border-t border-slate-200 align-top" data-testid="exercise">
      <th scope="row" className={cx("px-3 py-2.5 font-normal @xl:px-4", skipped && "opacity-60")}>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cx("text-base font-bold leading-snug text-slate-900 @xl:text-lg", skipped && "line-through")}>{r.name}</span>
          {r.weapons?.map((w) => (
            <WeaponTag key={w} weapon={w} className="px-1.5 text-xs leading-5" />
          ))}
          {r.done === true ? <span className="rounded bg-emerald-100 px-1.5 text-xs font-bold leading-5 text-emerald-900">Done</span> : null}
          {skipped ? <span className="rounded bg-slate-200 px-1.5 text-xs font-bold leading-5 text-slate-800">Skipped</span> : null}
        </span>
        {r.description ? <span className="mt-0.5 block text-[15px] leading-snug text-slate-700 @xl:text-base">{r.description}</span> : null}
        {r.repsNote ? (
          <span className="mt-1 block text-sm leading-snug text-slate-700 @xl:hidden">
            <span aria-hidden>* </span>
            {r.repsNote}
          </span>
        ) : null}
        {r.links.length ? (
          <span className="mt-1.5 flex flex-wrap gap-2">
            {r.links.map((l, i) => (
              <ExternalLink key={i} href={l.url} className="no-print inline-flex min-h-8 items-center gap-1 rounded-full border border-slate-300 bg-white px-3 text-sm font-semibold text-gl-blue hover:bg-gl-blue-soft">
                <span aria-hidden>{youTubeId(l.url) ? "▶" : "↗"}</span> {l.label || (youTubeId(l.url) ? "Video" : "Link")}
              </ExternalLink>
            ))}
          </span>
        ) : null}
        {r.privateNotes ? (
          <span className="mt-1.5 block rounded-md border border-dashed border-slate-400 bg-slate-50 px-2 py-1 text-sm text-slate-800">
            <strong>Coach note:</strong> {r.privateNotes}
          </span>
        ) : null}
      </th>
      {counted ? (
        <>
          <td className="break-words px-1 py-2.5 text-center text-gl-blue">
            <Dose value={r.sets} />
          </td>
          <td className="break-words py-2.5 pl-1 pr-2 text-center text-gl-blue @xl:px-4 @xl:text-left">
            <Dose value={r.reps} footnote={Boolean(r.repsNote)} />
            {r.repsNote ? <span className={cx("hidden text-sm leading-snug text-slate-700 @xl:block", r.reps && "mt-0.5")}>{r.repsNote}</span> : null}
          </td>
        </>
      ) : null}
    </tr>
  );
}
