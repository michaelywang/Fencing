/**
 * At-a-glance wording for drills, weight-room style. `main` is the count
 * ("3 × 5 each side"), `timing` the work/rest ("30 s on / 15 s off").
 * Long free-text values stay readable: "on/off" is only used for short ones.
 */
export function doseParts(b: { sets?: string; reps?: string; work?: string; rest?: string }): { main: string; timing: string } {
  const sets = (b.sets ?? "").trim();
  const reps = (b.reps ?? "").trim();
  const work = (b.work ?? "").trim();
  const rest = (b.rest ?? "").trim();
  let main = "";
  if (sets && reps) main = `${sets} × ${reps}`;
  else if (sets) main = /^\d+$/.test(sets) ? `${sets} set${sets === "1" ? "" : "s"}` : sets;
  else if (reps) main = /^\d+$/.test(reps) ? `${reps} rep${reps === "1" ? "" : "s"}` : reps;
  const short = (x: string) => x.length <= 14;
  let timing = "";
  if (work && rest) timing = short(work) && short(rest) ? `${work} on / ${rest} off` : `${work} · rest: ${rest}`;
  else if (work) timing = work;
  else if (rest) timing = `rest ${rest}`;
  return { main, timing };
}

export function doseLabel(b: { sets?: string; reps?: string; work?: string; rest?: string }): string {
  const { main, timing } = doseParts(b);
  return [main, timing].filter(Boolean).join(" · ");
}

/** A count short enough for a bold workout-style chip ("3 × 5 each side"). */
export const CHIP_MAX = 26;

/** Short ASCII templates coaches can drop into a drill diagram and edit. */
export const DIAGRAM_SNIPPETS: Array<{ label: string; text: string }> = [
  {
    label: "Strip",
    text: ["|----+----+----+----|----+----+----+----|", " A >>>          center          <<< B"].join("\n"),
  },
  {
    label: "Two fencers",
    text: ["   o/          \\o", "  /|   -->  <-- |\\", "  / \\          / \\", "   A            B"].join("\n"),
  },
  {
    label: "Footwork",
    text: ["adv  adv  ret  LUNGE  recover", " >    >    <    >>>     <<"].join("\n"),
  },
  {
    label: "Blade lines",
    text: ["   6 | 4      (fencer's view)", "  ---+---", "   8 | 7"].join("\n"),
  },
];
