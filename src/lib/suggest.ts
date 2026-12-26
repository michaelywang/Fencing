/**
 * What the exercise editor offers while a coach types (pure, client-safe):
 * exercises from earlier practices, the exercise library, and the exercises on
 * the injury prevention page.
 */
import type { ExerciseText } from "./exercises";
import type { Weapon } from "./weapons";

export interface KnownExercise extends ExerciseText {
  /** Empty = everyone. */
  weapons: Weapon[];
  themeId: string | null;
  categoryId: string | null;
}

export interface LibraryExercise extends KnownExercise {
  drillId: string;
  version: number;
}

export interface PastPractice {
  id: string;
  date: string;
  title: string;
  exercises: KnownExercise[];
}

export interface PreventionArea {
  title: string;
  exercises: KnownExercise[];
}

export interface KnownExercises {
  /** Newest first. */
  practices: PastPractice[];
  library: LibraryExercise[];
  prevention: PreventionArea[];
}

export const NOTHING_KNOWN: KnownExercises = { practices: [], library: [], prevention: [] };

export interface Suggestion extends KnownExercise {
  /** Where it comes from: a practice date, the library or an area of the prevention page. */
  from: { date: string } | { place: "library" } | { place: "prevention"; area: string };
  drill?: { drillId: string; version: number };
}

const plain = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Every exercise once (by name): the latest practice that had it, else the library, else the prevention page. */
export function uniqueKnown(known: KnownExercises): Suggestion[] {
  const out = new Map<string, Suggestion>();
  const add = (e: Suggestion) => {
    const key = plain(e.name);
    if (key && !out.has(key)) out.set(key, e);
  };
  for (const p of known.practices) for (const e of p.exercises) add({ ...e, from: { date: p.date } });
  for (const { drillId, version, ...e } of known.library) add({ ...e, from: { place: "library" }, drill: { drillId, version } });
  for (const a of known.prevention) for (const e of a.exercises) add({ ...e, from: { place: "prevention", area: a.title } });
  return [...out.values()];
}

/**
 * The best matches for what was typed. Every word must appear in the name;
 * exercises of the theme being filled come first, then names that start with
 * the text. With nothing typed: the theme's own exercises, latest first.
 */
export function searchKnown(all: readonly Suggestion[], typed: string, opts: { themeId?: string | null; skip?: readonly string[]; max?: number } = {}): Suggestion[] {
  const q = plain(typed);
  const skip = new Set((opts.skip ?? []).map(plain));
  const words = q.split(" ").filter(Boolean);
  const scored: Array<{ s: Suggestion; score: number; i: number }> = [];
  all.forEach((s, i) => {
    const name = plain(s.name);
    if (skip.has(name)) return;
    const mine = Boolean(opts.themeId) && s.themeId === opts.themeId;
    if (!words.length) {
      if (mine) scored.push({ s, score: 0, i });
      return;
    }
    if (!words.every((w) => name.includes(w))) return;
    const starts = name.startsWith(q);
    const wordStart = starts || words.every((w) => name.startsWith(w) || name.includes(` ${w}`));
    scored.push({ s, score: (mine ? 4 : 0) + (starts ? 2 : 0) + (wordStart ? 1 : 0), i });
  });
  return scored
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, opts.max ?? 8)
    .map((x) => x.s);
}

/** The latest earlier practice that worked on a theme, with those exercises ("Same as Dec 10"). */
export function lastWithTheme(known: KnownExercises, themeId: string, before: string): { practice: PastPractice; exercises: KnownExercise[] } | null {
  for (const practice of known.practices) {
    if (practice.date >= before) continue;
    const exercises = practice.exercises.filter((e) => e.themeId === themeId);
    if (exercises.length) return { practice, exercises };
  }
  return null;
}
