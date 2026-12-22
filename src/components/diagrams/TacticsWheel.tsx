"use client";

import { useState } from "react";
import { cx } from "@/components/ui";

/** Each action is beaten by the next one, and the last is beaten by the first. */
const WHEEL = [
  { name: "Simple attack", why: "Its speed catches a fencer who is still busy faking." },
  { name: "Parry-riposte", why: "The parry blocks the attack, and the riposte hits straight back." },
  { name: "Compound attack", why: "Its fake draws the parry, and the real hit goes around it." },
  { name: "Counterattack", why: "It lands while the attacker is still busy with the fake." },
  { name: "Counter-time", why: "The attacker expects the counterattack, parries it and scores." },
  { name: "Feint in time", why: "It is a fake counterattack. It draws the parry and goes around it." },
] as const;

// Centers of the six boxes, in percent of a square.
const AT = [
  [50, 10],
  [82, 30],
  [82, 70],
  [50, 90],
  [18, 70],
  [18, 30],
] as const;

export function TacticsWheel() {
  const [picked, setPicked] = useState(0);
  const beats = (picked + 1) % WHEEL.length;
  return (
    <figure className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:p-4" data-testid="tactics-wheel">
      <figcaption className="font-display text-xl font-bold leading-tight text-gl-blue">The tactical wheel</figcaption>
      <p className="text-sm text-slate-700">Tap an action to see what beats it.</p>
      <div className="relative mx-auto mt-2 aspect-square w-full max-w-sm">
        <svg viewBox="0 0 100 100" aria-hidden className="absolute inset-0 h-full w-full">
          <defs>
            <marker id="wheel-tip" viewBox="0 0 6 6" refX="4" refY="3" markerWidth="4" markerHeight="4" orient="auto">
              <path d="M0 0L6 3L0 6Z" fill="context-stroke" />
            </marker>
          </defs>
          {AT.map(([x, y], i) => {
            const [x2, y2] = AT[(i + 1) % AT.length];
            const on = i === picked;
            const trim = x === x2 ? 0.24 : 0.36;
            const p = (t: number) => `${x + (x2 - x) * t} ${y + (y2 - y) * t}`;
            return <path key={i} d={`M${p(trim)}L${p(1 - trim)}`} stroke={on ? "var(--color-gl-red)" : "#64748b"} strokeWidth={on ? 1.8 : 0.9} markerEnd="url(#wheel-tip)" />;
          })}
        </svg>
        {WHEEL.map((a, i) => (
          <button
            key={a.name}
            type="button"
            aria-pressed={i === picked}
            onClick={() => setPicked(i)}
            style={{ left: `${AT[i][0]}%`, top: `${AT[i][1]}%` }}
            className={cx(
              "absolute flex min-h-12 w-[34%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-md border-2 px-1 py-1 text-center text-sm font-bold leading-tight",
              i === picked ? "border-gl-blue bg-gl-blue text-white" : i === beats ? "border-gl-red bg-gl-red-soft text-gl-red-dark" : "border-slate-400 bg-white text-slate-900 hover:bg-slate-50",
            )}
          >
            {a.name}
            {i === beats ? <span className="text-xs font-semibold">beats it</span> : null}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="mt-3 rounded-md bg-gl-blue-soft px-3 py-2 text-base text-slate-900">
        <strong>
          {WHEEL[beats].name} beats {WHEEL[picked].name.toLowerCase()}.
        </strong>{" "}
        {WHEEL[beats].why}
      </p>
    </figure>
  );
}
