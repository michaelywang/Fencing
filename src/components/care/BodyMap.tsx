import { Fencer } from "@/components/diagrams/Fencer";
import { readableOn } from "@/lib/appearance";
import type { PublicSection } from "@/lib/hub/pages";

/** Where each starting section sits on the fencer (in the drawing's own units, see Fencer). */
const SPOTS: Record<string, readonly [number, number]> = {
  "shoulder-arm": [31, -60],
  "core-back": [11, -46],
  "hips-thighs": [21, -30],
  knees: [40, -27],
  "ankles-feet": [42, -5],
  concussion: [22, -72],
  "arm-shoulder": [36, -60],
  "low-back": [9, -43],
  "thigh-groin": [22, -30],
  "front-of-knee": [40, -27],
  "ankle-sprain": [42, -5],
  "achilles-heel": [-31, -3],
};
const SCALE = 3;
const FLOOR = { x: 128, y: 262 };

export const BODY_MAP_ID = "body-map";

/**
 * A fencer in a lunge with a numbered dot on each spot, and the same numbers in
 * a list. Sections without a spot (one a coach added) close the list, unnumbered.
 */
export function BodyMap({ title, sections, color }: { title: string; sections: readonly PublicSection[]; color: string }) {
  if (!sections.length) return null;
  const on = readableOn(color);
  const spots = sections.filter((s) => SPOTS[s.key]);
  const others = sections.filter((s) => !SPOTS[s.key]);
  const item = (s: PublicSection, badge: string) => (
    <li key={s.key} className="flex">
      <a href={`#${s.key}`} className="flex min-h-11 w-full items-center gap-2 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm font-bold leading-tight text-slate-900 hover:bg-slate-50">
        <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm" style={{ background: color, color: on }}>
          {badge}
        </span>
        {s.title}
      </a>
    </li>
  );
  return (
    <nav id={BODY_MAP_ID} aria-label={title} data-testid="body-map" className="no-print rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <h2 className="font-display text-xl font-bold uppercase leading-tight tracking-tight text-gl-blue">{title}</h2>
      <svg viewBox="0 0 405 282" className="mx-auto mt-1 block h-auto w-full max-w-sm" aria-hidden>
        <line x1={8} y1={FLOOR.y + 11} x2={397} y2={FLOOR.y + 11} stroke="#cbd5e1" strokeWidth={3} strokeLinecap="round" />
        <g transform={`translate(${FLOOR.x} ${FLOOR.y}) scale(${SCALE})`}>
          <Fencer x={0} y={0} pose="lunge" color="#94a3b8" />
        </g>
        {spots.map((s, i) => {
          const at = SPOTS[s.key];
          const x = FLOOR.x + at[0] * SCALE;
          const y = FLOOR.y + at[1] * SCALE;
          return (
            <a key={s.key} href={`#${s.key}`} tabIndex={-1}>
              <circle cx={x} cy={y} r={24} fill="transparent" />
              <circle cx={x} cy={y} r={15} fill={color} stroke="#fff" strokeWidth={3} />
              <text x={x} y={y + 6} textAnchor="middle" fontSize={17} fontWeight={700} fill={on} fontFamily="var(--font-sans)">
                {i + 1}
              </text>
            </a>
          );
        })}
      </svg>
      <ol className="mt-2 grid grid-cols-2 gap-1.5">
        {spots.map((s, i) => item(s, String(i + 1)))}
        {others.map((s) => item(s, "+"))}
      </ol>
    </nav>
  );
}
