"use client";

import { useState } from "react";
import { hubButtonClass } from "@/components/hub/bits";
import { cx } from "@/components/ui";
import { Fencer, type Pose } from "./Fencer";

interface Side {
  x: number;
  pose: Pose;
  light?: boolean;
}
interface Step {
  left: Side;
  right: Side;
  text: string;
}
interface Exchange {
  name: string;
  weapon: string;
  steps: Step[];
  answer: string;
}

const START: Pick<Step, "left" | "right"> = { left: { x: 92, pose: "garde" }, right: { x: 268, pose: "garde" } };

const EXCHANGES: Exchange[] = [
  {
    name: "Attack lands",
    weapon: "Foil or saber",
    steps: [
      { ...START, text: "Both fencers are en garde." },
      { left: { x: 112, pose: "extend" }, right: { x: 252, pose: "garde" }, text: "Blue reaches out and starts the attack. Red waits." },
      { left: { x: 134, pose: "lunge", light: true }, right: { x: 228, pose: "extend", light: true }, text: "Blue lunges and hits. Red sticks out an arm at the last moment and hits too. Two lights." },
    ],
    answer: "Touch for Blue. Blue started the attack, and nothing took it away. Red's late hit doesn't count.",
  },
  {
    name: "Parry and riposte",
    weapon: "Foil or saber",
    steps: [
      { ...START, text: "Both fencers are en garde." },
      { left: { x: 124, pose: "lunge" }, right: { x: 234, pose: "parry" }, text: "Blue attacks. Red blocks the blade. That is a parry." },
      { left: { x: 130, pose: "lunge" }, right: { x: 222, pose: "extend", light: true }, text: "Red answers straight away and hits. That is a riposte. One light." },
    ],
    answer: "Touch for Red. The parry ended Blue's attack and made it Red's turn.",
  },
  {
    name: "Attack falls short",
    weapon: "Foil or saber",
    steps: [
      { left: { x: 92, pose: "extend" }, right: { x: 256, pose: "garde" }, text: "Blue starts the attack." },
      { left: { x: 100, pose: "lunge" }, right: { x: 292, pose: "garde" }, text: "Red steps back. Blue's lunge misses." },
      { left: { x: 126, pose: "extend", light: true }, right: { x: 224, pose: "lunge", light: true }, text: "Now Red attacks. Blue pokes at the same time. Both hit. Two lights." },
    ],
    answer: "Touch for Red. Blue's attack was over when it missed, so the new attack belongs to Red.",
  },
  {
    name: "Both hit in épée",
    weapon: "Épée",
    steps: [
      { ...START, text: "Both fencers are en garde. This time the weapon is épée." },
      { left: { x: 110, pose: "extend" }, right: { x: 250, pose: "extend" }, text: "Both reach for the target at the same time." },
      { left: { x: 134, pose: "lunge", light: true }, right: { x: 228, pose: "extend", light: true }, text: "Both land within 1/25 of a second. Two lights." },
    ],
    answer: "Both score. Épée has no right of way, so the referee doesn't have to choose.",
  },
];

function Light({ x, on, name, color }: { x: number; on: boolean; name: string; color: string }) {
  return (
    <g transform={`translate(${x} 8)`}>
      <rect width={104} height={30} rx={6} fill={on ? color : "#fff"} stroke={on ? color : "#64748b"} strokeWidth={2} strokeDasharray={on ? undefined : "4 3"} />
      <text x={52} y={20} textAnchor="middle" fontSize={15} fontWeight={700} fill={on ? "#fff" : "#475569"}>
        {on ? `● ${name} hit` : name}
      </text>
    </g>
  );
}

/** Four short exchanges, one step at a time. The answer shows only when asked for. */
export function RightOfWay() {
  const [n, setN] = useState(0);
  const [at, setAt] = useState(0);
  const ex = EXCHANGES[n];
  const last = ex.steps.length - 1;
  const answered = at > last;
  const step = ex.steps[Math.min(at, last)];
  const choose = (i: number) => {
    setN(i);
    setAt(0);
  };
  return (
    <figure className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:p-4" data-testid="right-of-way">
      <figcaption className="font-display text-xl font-bold leading-tight text-gl-blue">Make the call</figcaption>
      <div role="group" aria-label="Choose an exchange" className="mt-2 grid grid-cols-2 gap-1.5">
        {EXCHANGES.map((e, i) => (
          <button
            key={e.name}
            type="button"
            aria-pressed={i === n}
            onClick={() => choose(i)}
            className={cx("min-h-11 rounded-md border px-2 text-sm font-semibold leading-tight", i === n ? "border-gl-blue bg-gl-blue text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50")}
          >
            {i + 1}. {e.name}
          </button>
        ))}
      </div>
      <svg viewBox="0 0 360 168" role="img" aria-label={`${ex.name}. ${step.text}`} className="mx-auto mt-3 block h-auto w-full max-w-md" fontFamily="var(--font-sans)">
        <Light x={8} on={Boolean(step.left.light)} name="Blue" color="var(--color-gl-blue)" />
        <Light x={248} on={Boolean(step.right.light)} name="Red" color="var(--color-gl-red)" />
        <path d="M10 146H350" stroke="#475569" strokeWidth={3} />
        <Fencer x={step.left.x} y={142} pose={step.left.pose} color="var(--color-gl-blue)" />
        <Fencer x={step.right.x} y={142} pose={step.right.pose} facing="left" color="var(--color-gl-red)" />
        <text x={8} y={164} fontSize={14} fontWeight={600} fill="#0f172a">
          Blue (left)
        </text>
        <text x={352} y={164} textAnchor="end" fontSize={14} fontWeight={600} fill="#0f172a">
          Red (right)
        </text>
      </svg>
      <div aria-live="polite" className="mt-2 min-h-24 text-base leading-snug text-slate-900">
        <p className="text-sm font-semibold text-slate-600">
          {ex.weapon} · step {Math.min(at, last) + 1} of {ex.steps.length}
        </p>
        <p>{step.text}</p>
        {answered ? <p className="mt-2 rounded-md bg-gl-blue-soft px-3 py-2 font-semibold">{ex.answer}</p> : at === last ? <p className="mt-1 font-bold">Who gets the touch?</p> : null}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => setAt((s) => Math.max(0, s - 1))} disabled={at === 0} className={hubButtonClass("outline", "flex-1 disabled:border-slate-300 disabled:text-slate-500")}>
          Back
        </button>
        {answered ? (
          <button type="button" onClick={() => choose((n + 1) % EXCHANGES.length)} className={hubButtonClass("primary", "flex-1")}>
            Next exchange
          </button>
        ) : (
          <button type="button" onClick={() => setAt((s) => s + 1)} className={hubButtonClass("primary", "flex-1")}>
            {at === last ? "Show the answer" : "Next"}
          </button>
        )}
      </div>
    </figure>
  );
}
