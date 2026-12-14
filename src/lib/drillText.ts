/**
 * At-a-glance wording for drills, weight-room style: "3 × 5 each side",
 * "4 sets · 30 s on / 15 s off".
 */
export function doseLabel(b: { sets?: string; reps?: string; work?: string; rest?: string }): string {
  const sets = (b.sets ?? "").trim();
  const reps = (b.reps ?? "").trim();
  const work = (b.work ?? "").trim();
  const rest = (b.rest ?? "").trim();
  const parts: string[] = [];
  if (sets && reps) parts.push(`${sets} × ${reps}`);
  else if (sets) parts.push(/^\d+$/.test(sets) ? `${sets} set${sets === "1" ? "" : "s"}` : sets);
  else if (reps) parts.push(/^\d+$/.test(reps) ? `${reps} rep${reps === "1" ? "" : "s"}` : reps);
  if (work && rest) parts.push(`${work} on / ${rest} off`);
  else if (work) parts.push(work);
  else if (rest) parts.push(`rest ${rest}`);
  return parts.join(" · ");
}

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
