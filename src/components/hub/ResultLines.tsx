import { cx } from "@/components/ui";
import { TEAM_LABEL, ordinal, outcomeOf, type TeamResult } from "@/lib/hub/results";
import { WEAPON_BOUTS } from "@/lib/hub/results";
import { WEAPONS, WEAPON_LABEL } from "@/lib/weapons";
import { LinkButtons } from "./bits";

const OUTCOME = { win: { label: "Win", cls: "bg-emerald-800 text-white" }, loss: { label: "Loss", cls: "bg-slate-600 text-white" }, tie: { label: "Tie", cls: "bg-slate-600 text-white" } } as const;

export function placeText(r: Pick<TeamResult, "place" | "fieldSize">): string {
  return r.place === null ? "" : `${ordinal(r.place)}${r.fieldSize ? ` of ${r.fieldSize}` : " place"}`;
}

/** One short line, e.g. for lists: "Girls 18–9 Win". */
export function ResultChips({ results }: { results: readonly TeamResult[] }) {
  return (
    <span className="flex flex-wrap gap-1.5" data-testid="result-chips">
      {results.map((r) => {
        const o = outcomeOf(r);
        return (
          <span key={r.team} className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white py-0.5 pl-2 pr-0.5 text-sm font-semibold text-slate-900">
            {TEAM_LABEL[r.team]} <span className="tabular-nums">{o ? `${r.glScore}–${r.oppScore}` : placeText(r)}</span>
            {o ? <span className={cx("rounded-sm px-1.5 text-xs font-bold leading-5", OUTCOME[o].cls)}>{OUTCOME[o].label}</span> : <span className="pr-1" />}
          </span>
        );
      })}
    </span>
  );
}

/** Full result of one team: score or place, bouts by weapon, note and links. */
export function TeamResultPanel({ result, opponent }: { result: TeamResult; opponent: string }) {
  const o = outcomeOf(result);
  const weapons = WEAPONS.filter((w) => result[w] !== null);
  return (
    <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-display text-xl font-bold leading-none text-slate-900">{TEAM_LABEL[result.team]}</h4>
        {o ? (
          <p className="flex items-center gap-2">
            <span className="sr-only">
              GL {result.glScore}, {opponent || "opponent"} {result.oppScore}
            </span>
            <span aria-hidden className="font-display text-3xl font-bold leading-none tabular-nums text-gl-blue">
              {result.glScore}–{result.oppScore}
            </span>
            <span className={cx("rounded px-2 py-0.5 text-sm font-bold", OUTCOME[o].cls)}>{OUTCOME[o].label}</span>
          </p>
        ) : (
          <p className="font-display text-2xl font-bold leading-none text-gl-blue">{placeText(result)}</p>
        )}
      </div>
      {weapons.length ? (
        <dl className="space-y-1.5" aria-label="Bouts won by weapon">
          {weapons.map((w) => (
            <div key={w} className="grid grid-cols-[3.5rem_1fr_3.5rem] items-center gap-2 text-sm">
              <dt className="font-semibold text-slate-800">{WEAPON_LABEL[w]}</dt>
              <dd aria-hidden className="flex gap-0.5">
                {Array.from({ length: WEAPON_BOUTS }, (_, i) => (
                  <span key={i} className={cx("h-3 flex-1 rounded-sm border", i < (result[w] ?? 0) ? "border-transparent" : "border-slate-300 bg-white")} style={i < (result[w] ?? 0) ? { background: `var(--color-${w})` } : undefined} />
                ))}
              </dd>
              <dd className="text-right font-semibold tabular-nums text-slate-900">
                {result[w]} of {WEAPON_BOUTS}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {result.note ? <p className="text-sm text-slate-700">{result.note}</p> : null}
      <LinkButtons links={result.links} />
    </div>
  );
}
