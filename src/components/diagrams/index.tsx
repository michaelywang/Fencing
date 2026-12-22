import type { ComponentType } from "react";
import { parseGlossary, type DiagramKey } from "@/lib/hub/pages";
import { GlossarySearch } from "./GlossarySearch";
import { RightOfWay } from "./RightOfWay";
import { TacticsWheel } from "./TacticsWheel";
import { Cards, DualMeet, Parries, StatePath, Strip, Targets } from "./drawings";

const DRAWINGS: Record<Exclude<DiagramKey, "glossary">, ComponentType> = {
  "dual-meet": DualMeet,
  targets: Targets,
  "right-of-way": RightOfWay,
  "state-path": StatePath,
  strip: Strip,
  parries: Parries,
  "tactics-wheel": TacticsWheel,
  cards: Cards,
};

/** A built-in drawing by name. The glossary is made from the section's own text. */
export function Diagram({ name, text = "" }: { name: DiagramKey; text?: string }) {
  if (name === "glossary") {
    const terms = parseGlossary(text);
    return terms.length ? <GlossarySearch terms={terms} /> : null;
  }
  const Drawing = DRAWINGS[name];
  return Drawing ? <Drawing /> : null;
}
