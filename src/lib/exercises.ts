/**
 * Practices as sets and reps (pure functions, client-safe).
 *
 * A practice is a list of exercises. Each one has a name, an optional line of
 * description, sets, reps and an optional footnote that says what one rep is,
 * and it is filed under a theme and, if wanted, a subcategory. Exercises are
 * stored as practice blocks, so copying, templates, history, publishing and
 * backups all keep working; `start` is simply the order.
 *
 * Practices written before this in the longer, timed format are shown in the
 * same short form. Their stored text is not touched: the short version is
 * worked out here each time, until a coach edits or simplifies the exercise.
 */
import type { BlockCategory } from "./constants";
import { THEME_WEAPONS, indexCurriculum, type Curriculum, type CurriculumTheme, type ThemeWeapon } from "./curriculum";
import { normalCase } from "./meets";
import { newBlockId } from "./practice";
import type { Block, Link } from "./schemas";
import { WEAPONS, type Weapon, type WeaponFilter } from "./weapons";

// ---------------------------------------------------------------------------
// Themes
// ---------------------------------------------------------------------------
export interface ThemeRef {
  /** Unique within a practice: the theme's id, or `type:…` when no matching theme exists. */
  key: string;
  id: string | null;
  name: string;
  color: string;
  weapon: ThemeWeapon;
}

/**
 * Where an exercise without a theme belongs, from its older block type. The key
 * is looked up among the all-weapons themes first, so a renamed or recolored
 * theme is followed; the name and color here are only used if it was removed.
 * Logistics (setting up strips, water) are not exercises and are left out.
 */
const TYPE_THEME: Record<BlockCategory, { key: string; name: string; color: string } | null> = {
  warmup: { key: "warm-up", name: "Warm-up", color: "#b45309" },
  footwork: { key: "footwork-distance", name: "Footwork", color: "#334155" },
  conditioning: { key: "conditioning", name: "Conditioning", color: "#0369a1" },
  technical: { key: "blade-work", name: "Blade work", color: "#15803d" },
  lesson: { key: "blade-work", name: "Blade work", color: "#15803d" },
  tactical: { key: "tactics", name: "Tactics", color: "#7c3aed" },
  bouting: { key: "bouting-competition", name: "Bouting", color: "#b91c1c" },
  closing: { key: "cool-down", name: "Cool-down", color: "#0f766e" },
  other: { key: "other", name: "Other", color: "#64748b" },
  break: null,
  equipment: null,
};
/** Prevention exercises, in a practice and on the Injury Care page. */
export const INJURY_THEME = { key: "injury-prevention", name: "Injury prevention", color: "#c026d3" };
/** Older practices also list water and room changes as activities of type "other", with their minutes. */
const LOGISTICS = /^(water|break|set[- ]?up|clean[- ]?up|move to|transition)\b/i;

/** The block type that goes with a theme, so older copies of a practice still make sense of it. */
export function typeForTheme(themeKey: string | undefined, weapon: ThemeWeapon = "all"): BlockCategory {
  if (weapon !== "all") return "technical";
  if (themeKey === INJURY_THEME.key) return "conditioning";
  const hit = (Object.entries(TYPE_THEME) as Array<[BlockCategory, { key: string } | null]>).find(([, t]) => t !== null && t.key === themeKey);
  return hit ? hit[0] : "other";
}

interface ThemedBlock {
  title: string;
  category: BlockCategory;
  /** Minutes in the older, timed format; a sets-and-reps exercise always holds 1. */
  duration?: number;
  themeId?: string | null;
  categoryId?: string | null;
}

const refOf = (t: CurriculumTheme): ThemeRef => ({ key: t.id, id: t.id, name: t.name, color: t.color, weapon: t.weapon });

/** The theme and subcategory a block is shown under. Null for logistics that are not exercises. */
export function themeOf(b: ThemedBlock, curriculum: Curriculum | null | undefined): { theme: ThemeRef; category: { id: string; name: string } | null } | null {
  const idx = indexCurriculum(curriculum);
  const filed = idx.theme(b.themeId);
  if (filed) {
    const cat = idx.category(b.categoryId);
    return {
      theme: refOf(filed),
      category: cat && cat.themeId === filed.id ? { id: cat.id, name: cat.name } : null,
    };
  }
  if (b.category === "other" && (b.duration ?? 1) > 1 && LOGISTICS.test(b.title.replace(LABEL, ""))) return null;
  const byType = b.category === "other" && /\b(injur|prehab|rehab)/i.test(b.title) ? INJURY_THEME : TYPE_THEME[b.category];
  if (!byType) return null;
  const real = curriculum?.themes.find((t) => t.weapon === "all" && t.key === byType.key && !t.archived);
  return {
    theme: real ? refOf(real) : { key: `type:${byType.key}`, id: null, name: byType.name, color: byType.color, weapon: "all" },
    category: null,
  };
}

// ---------------------------------------------------------------------------
// One exercise
// ---------------------------------------------------------------------------
/** The parts of an exercise a reader sees. Practices and the injury pages share this shape. */
export interface ExerciseText {
  name: string;
  /** How to do it, in about a line. */
  description: string;
  sets: string;
  reps: string;
  /** Footnote under the reps: what one rep is. */
  repsNote: string;
  links: Link[];
}

export interface Exercise extends ExerciseText {
  id: string;
  /** Stored blocks behind this line. Older practices repeat an exercise once per weapon; it is shown once. */
  ids: string[];
  /** Empty = everyone. */
  weapons: Weapon[];
  theme: ThemeRef;
  category: { id: string; name: string } | null;
  /** Written in the older, longer format (so this is a shortened version). */
  detailed: boolean;
  // coach views only
  done?: boolean | null;
  privateNotes?: string;
}

/** A practice block as any view has it: public payload, working copy or template. */
export interface BlockLike extends ThemedBlock {
  id: string;
  scope: "shared" | "weapon";
  weapons: readonly Weapon[];
  start: number;
  summary?: string;
  sets: string;
  reps: string;
  repsNote?: string;
  links: readonly Link[];
  notes: string;
  objective: string;
  setup: string;
  steps: readonly string[];
  cues: readonly string[];
  partnerRoles: string;
  rotation: string;
  successCriteria: string;
  work: string;
  rest: string;
  variations?: { beginner: string; experienced: string; easier: string; harder: string };
  done?: boolean | null;
  privateNotes?: string;
}

/** "TECHNIQUE | Parry 4" → the label in capitals before the bar. */
const LABEL = /^[^|\p{Ll}]{2,60}\|\s*(?=\S)/u;

/** Written in the older format: it has steps, cues, timing or a "LABEL | name" title (which a coach may also type in a new exercise). */
export function isDetailed(b: Omit<BlockLike, "id" | "scope" | "weapons" | "start">): boolean {
  return Boolean(
    b.notes || b.objective || b.setup || b.partnerRoles || b.rotation || b.successCriteria || b.work || b.rest || b.steps.length || b.cues.length || (b.variations && Object.values(b.variations).some(Boolean)) || (b.duration !== 1 && LABEL.test(b.title)),
  );
}

const arrows = (s: string) => s.replace(/\s*->\s*/g, " → ");

/** The exercise name without the older "LABEL |" prefix and all-capitals spelling. */
export function plainName(title: string): string {
  return arrows(normalCase(title.replace(LABEL, "").trim()));
}

/** The first sentence, short enough for one or two lines on a phone. */
export function firstSentence(text: string, max = 180): string {
  const line = text.trim().split(/\n+/)[0]?.trim() ?? "";
  const m = /^(.{8,}?[.!?])(?=\s+[\p{Lu}\d"“]|$)/u.exec(line);
  const s = (m ? m[1] : line).trim();
  if (s.length <= max) return arrows(s);
  const cut = s.slice(0, max);
  return `${arrows(cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 25)).replace(/[\s,;:]+$/, ""))}…`;
}

const COUNT = /^(\d+(?:[.,]\d+)?(?:\s*[–-]\s*\d+(?:[.,]\d+)?)?)(?![\d:/])\s*(.*)$/;

/** Older sets and reps hold whole sentences ("3–5 purposeful feeds/role/round"): keep the number, move the rest to the footnote. */
function shortDose(sets: string, reps: string): { sets: string; reps: string; repsNote: string } {
  const s = COUNT.exec(sets.trim());
  const r = COUNT.exec(reps.trim());
  const out = { sets: s ? s[1] : sets.trim(), reps: reps.trim(), repsNote: "" };
  if (/^see\b/i.test(out.reps)) out.reps = ""; // points at the longer steps, which are not shown
  else if (r && r[2].length > 14) {
    out.reps = r[1];
    out.repsNote = r[2];
  }
  return out;
}

/** "8-10" reads as "8–10". A spreadsheet would also take the first one for a date. */
export const numberRange = (s: string): string => s.trim().replace(/(\d)\s*-\s*(?=\d)/g, "$1–");

/** What the short form of a block says. */
export function exerciseText(b: Omit<BlockLike, "id" | "scope" | "weapons" | "start">): ExerciseText {
  const own = { description: (b.summary ?? "").trim(), repsNote: (b.repsNote ?? "").trim() };
  if (!isDetailed(b)) return { name: b.title.trim(), ...own, sets: numberRange(b.sets), reps: numberRange(b.reps), links: [...b.links] };
  const short = shortDose(b.sets, b.reps);
  return {
    name: plainName(b.title),
    description: own.description || firstSentence(b.notes || b.objective),
    sets: numberRange(short.sets),
    reps: numberRange(short.reps),
    repsNote: own.repsNote || short.repsNote,
    links: [], // general references that were repeated on every drill
  };
}

/** What an exercise in the older format says beyond its short form. Shown to coaches, and kept in the practice log. */
export function longerText(b: Partial<Omit<BlockLike, "scope" | "weapons" | "start">> & { equipment?: readonly string[]; diagram?: string }): Array<{ label: string; text: string }> {
  const out: Array<{ label: string; text: string }> = [];
  const add = (label: string, text: string | readonly string[] | undefined) => {
    const t = (typeof text === "string" ? text : (text ?? []).map((x) => x.trim()).filter(Boolean).join("\n")).trim();
    if (t) out.push({ label, text: t });
  };
  add("Note", b.notes);
  add("Objective", b.objective);
  add("Setup", b.setup);
  add("Equipment", (b.equipment ?? []).join(", "));
  add("Steps", (b.steps ?? []).map((x, i) => `${i + 1}. ${x}`));
  add("Cues", (b.cues ?? []).join(" · "));
  add("Partners", b.partnerRoles);
  add("Rotation", b.rotation);
  add("Success looks like", b.successCriteria);
  add("Work", b.work);
  add("Rest", b.rest);
  add("Beginners", b.variations?.beginner);
  add("Experienced", b.variations?.experienced);
  add("Easier", b.variations?.easier);
  add("Harder", b.variations?.harder);
  add("Drawing", b.diagram);
  return out;
}

const laneOrder = (b: { scope: string; weapons: readonly Weapon[] }) => (b.scope === "shared" ? 0 : 1 + WEAPONS.indexOf(b.weapons[0]));
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Blocks → the exercises of the practice, in order. */
export function toExercises(blocks: readonly BlockLike[], curriculum: Curriculum | null | undefined): Exercise[] {
  const out: Exercise[] = [];
  const parallel = new Map<string, Exercise>();
  const sorted = [...blocks].sort((a, b) => a.start - b.start || laneOrder(a) - laneOrder(b) || a.id.localeCompare(b.id));
  for (const b of sorted) {
    const filed = themeOf(b, curriculum);
    if (!filed) continue;
    const detailed = isDetailed(b);
    const text = exerciseText(b);
    const weapons = b.scope === "shared" ? [] : [...b.weapons];
    // The older format repeats the same exercise once per weapon, at the same minute.
    const key = detailed && weapons.length && text.name ? [b.start, filed.theme.key, filed.category?.id ?? "", norm(text.name), norm(text.sets), norm(text.reps)].join("|") : "";
    const twin = key ? parallel.get(key) : undefined;
    if (twin) {
      twin.ids.push(b.id);
      const all = WEAPONS.filter((w) => twin.weapons.includes(w) || weapons.includes(w));
      twin.weapons = all.length === WEAPONS.length ? [] : all;
      if (twin.done !== b.done) twin.done = null;
      continue;
    }
    const e: Exercise = { id: b.id, ids: [b.id], ...text, weapons: weapons.length === WEAPONS.length ? [] : weapons, theme: filed.theme, category: filed.category, detailed };
    if (b.done !== undefined) e.done = b.done;
    if (b.privateNotes) e.privateNotes = b.privateNotes;
    if (key) parallel.set(key, e);
    out.push(e);
  }
  return out;
}

/** The exercises one weapon does (everyone's plus its own). */
export const forWeapon = <T extends { weapons: readonly Weapon[] }>(list: readonly T[], weapon: WeaponFilter): T[] => (weapon === "all" ? [...list] : list.filter((e) => !e.weapons.length || e.weapons.includes(weapon)));

/** True when some exercises are for one weapon only, so a weapon filter is useful. */
export const hasWeaponWork = (list: readonly Pick<Exercise, "weapons">[]): boolean => list.some((e) => e.weapons.length > 0);

// ---------------------------------------------------------------------------
// Grouping: theme → subcategory → exercises
// ---------------------------------------------------------------------------
export interface SubGroup {
  category: { id: string; name: string } | null;
  exercises: Exercise[];
}
export interface ThemeGroup {
  theme: ThemeRef;
  count: number;
  subs: SubGroup[];
}

/**
 * One section per theme, in the order the themes first appear. Inside a theme,
 * exercises without a subcategory come first, then each subcategory.
 */
export function groupByTheme(list: readonly Exercise[]): ThemeGroup[] {
  const groups = new Map<string, ThemeGroup>();
  for (const e of list) {
    let g = groups.get(e.theme.key);
    if (!g) groups.set(e.theme.key, (g = { theme: e.theme, count: 0, subs: [] }));
    g.count++;
    const id = e.category?.id ?? null;
    let s = g.subs.find((x) => (x.category?.id ?? null) === id);
    if (!s) {
      s = { category: e.category, exercises: [] };
      if (id === null) g.subs.unshift(s);
      else g.subs.push(s);
    }
    s.exercises.push(e);
  }
  return [...groups.values()];
}

/** The order the grouped view shows, as one flat list. */
export const inGroupOrder = (list: readonly Exercise[]): Exercise[] => groupByTheme(list).flatMap((g) => g.subs.flatMap((s) => s.exercises));

// ---------------------------------------------------------------------------
// Sets: how much of a practice, a week or a season a theme had
// ---------------------------------------------------------------------------
/** The number that sets start with: "3", "3–4", "x3", "3 rounds" or "3 x 5 min", but not a time like "5 min", "5'" or "2:30". */
const SETS = /^[x~]?\s*(\d{1,3})(?![\d:.,'’′"″]|\s*(?:s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?)\b)/i;

/** How many sets an exercise counts for. A range counts as its lower number, and an exercise without a number as one set. */
export const setCount = (sets: string): number => Math.max(1, Number(SETS.exec(sets.trim())?.[1] ?? 1));

export const totalSets = (list: readonly Pick<Exercise, "sets">[]): number => list.reduce((n, e) => n + setCount(e.sets), 0);

export interface MixPart {
  theme: ThemeRef;
  sets: number;
}

/** How many sets each theme has, in practice order (for the color bar). */
export const themeMix = (list: readonly Exercise[]): MixPart[] => groupByTheme(list).map((g) => ({ theme: g.theme, sets: totalSets(g.subs.flatMap((s) => s.exercises)) }));

/** Several practices as one bar. Themes keep the coach's own order, so bars of different weeks can be compared. */
export function combineMix(mixes: readonly (readonly MixPart[])[], curriculum: Curriculum | null | undefined): MixPart[] {
  const out = new Map<string, MixPart>();
  for (const m of mixes.flat()) out.set(m.theme.key, { theme: m.theme, sets: m.sets + (out.get(m.theme.key)?.sets ?? 0) });
  const order = new Map((curriculum?.themes ?? []).map((t) => [t.id, THEME_WEAPONS.indexOf(t.weapon) * 1000 + t.sortOrder]));
  return [...out.values()].sort((a, b) => (order.get(a.theme.key) ?? 1e6) - (order.get(b.theme.key) ?? 1e6) || a.theme.name.localeCompare(b.theme.name));
}

// ---------------------------------------------------------------------------
// Roll-up: what a set of practices worked on
// ---------------------------------------------------------------------------
export interface PracticeLike {
  id: string;
  date: string;
  kind: string;
  status: string;
  blocks: readonly BlockLike[];
}

export interface RolledExercise extends ExerciseText {
  /** Practices it was part of. */
  times: number;
  /** The latest date, and the practice it links to. */
  lastDate: string;
  lastId: string;
  weapons: Weapon[];
}
export interface RolledCategory {
  category: { id: string; name: string } | null;
  sets: number;
  exercises: RolledExercise[];
}
export interface RolledTheme {
  /** What the theme means, in the coach's words. */
  description: string;
  theme: ThemeRef;
  sets: number;
  practices: number;
  categories: RolledCategory[];
}
export interface RollUp {
  themes: RolledTheme[];
  sets: number;
  /** Exercises done; one that comes back in another practice counts again. */
  count: number;
  practices: number;
}

const PRACTICE_KINDS = new Set(["practice", "recovery"]);

/** The exercises of a practice that count: not in a canceled practice, not logged as skipped. */
const counted = (ev: PracticeLike, curriculum: Curriculum | null | undefined, weapon: WeaponFilter): Exercise[] =>
  ev.status === "canceled" || !PRACTICE_KINDS.has(ev.kind) ? [] : forWeapon(toExercises(ev.blocks, curriculum), weapon).filter((e) => e.name && e.done !== false);

/** Themes ranked by how many sets they had. Canceled practices and exercises logged as skipped don't count. */
export function rollUp(events: readonly PracticeLike[], curriculum: Curriculum | null | undefined, weapon: WeaponFilter = "all"): RollUp {
  const themes = new Map<string, RolledTheme>();
  const seen = new Map<string, Set<string>>();
  const about = new Map((curriculum?.themes ?? []).map((t) => [t.id, t.description]));
  let sets = 0;
  let count = 0;
  let practices = 0;
  for (const ev of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    const list = counted(ev, curriculum, weapon);
    if (!list.length) continue;
    practices++;
    for (const e of list) {
      const n = setCount(e.sets);
      sets += n;
      count++;
      let t = themes.get(e.theme.key);
      if (!t) {
        themes.set(e.theme.key, (t = { theme: e.theme, description: about.get(e.theme.id ?? "") ?? "", sets: 0, practices: 0, categories: [] }));
        seen.set(e.theme.key, new Set());
      }
      t.sets += n;
      seen.get(e.theme.key)!.add(ev.id);
      let c = t.categories.find((x) => (x.category?.id ?? null) === (e.category?.id ?? null));
      if (!c) t.categories.push((c = { category: e.category, sets: 0, exercises: [] }));
      c.sets += n;
      const prev = c.exercises.find((x) => norm(x.name) === norm(e.name));
      const text = { name: e.name, description: e.description, sets: e.sets, reps: e.reps, repsNote: e.repsNote, links: e.links };
      if (prev) {
        const all = !prev.weapons.length || !e.weapons.length ? [] : WEAPONS.filter((w) => prev.weapons.includes(w) || e.weapons.includes(w));
        Object.assign(prev, text, { times: prev.lastId === ev.id ? prev.times : prev.times + 1, lastDate: ev.date, lastId: ev.id, weapons: all.length === WEAPONS.length ? [] : all });
      } else c.exercises.push({ ...text, times: 1, lastDate: ev.date, lastId: ev.id, weapons: [...e.weapons] });
    }
  }
  for (const [key, t] of themes) {
    t.practices = seen.get(key)!.size;
    t.categories.sort((a, b) => Number(!a.category) - Number(!b.category) || b.sets - a.sets || (a.category?.name ?? "").localeCompare(b.category?.name ?? ""));
    for (const c of t.categories) c.exercises.sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.times - a.times || a.name.localeCompare(b.name));
  }
  return { themes: [...themes.values()].sort((a, b) => b.sets - a.sets || a.theme.name.localeCompare(b.theme.name)), sets, count, practices };
}

export interface WeekRow {
  theme: ThemeRef;
  /** One number per week. */
  sets: number[];
  total: number;
}

/**
 * Sets per theme and week. `weeks` are the first days of the weeks, in
 * order. Every current theme for everyone has a row, also when it wasn't used.
 */
export function themesByWeek(events: readonly PracticeLike[], curriculum: Curriculum | null | undefined, weeks: readonly string[], weapon: WeaponFilter = "all"): WeekRow[] {
  const rows = new Map<string, WeekRow>();
  const row = (theme: ThemeRef) => rows.get(theme.key) ?? rows.set(theme.key, { theme, sets: weeks.map(() => 0), total: 0 }).get(theme.key)!;
  for (const t of curriculum?.themes ?? []) if (t.weapon === "all" && !t.archived) row(refOf(t));
  for (const ev of events) {
    const week = weeks.filter((w) => w <= ev.date).length - 1;
    if (week < 0) continue;
    for (const e of counted(ev, curriculum, weapon)) {
      const r = row(e.theme);
      const n = setCount(e.sets);
      r.sets[week] += n;
      r.total += n;
    }
  }
  return [...rows.values()];
}

// ---------------------------------------------------------------------------
// Editing
// ---------------------------------------------------------------------------
export function emptyBlock(patch: Partial<Block> = {}): Block {
  return {
    id: newBlockId(),
    scope: "shared",
    weapons: [],
    start: 0,
    duration: 1,
    category: "other",
    title: "",
    coach: "",
    station: "",
    allowOverlap: false,
    notes: "",
    privateNotes: "",
    source: null,
    objective: "",
    setup: "",
    equipment: [],
    steps: [],
    partnerRoles: "",
    rotation: "",
    cues: [],
    successCriteria: "",
    variations: { beginner: "", experienced: "", easier: "", harder: "" },
    sets: "",
    reps: "",
    repsNote: "",
    work: "",
    rest: "",
    links: [],
    summary: "",
    diagram: "",
    imageId: null,
    themeId: null,
    categoryId: null,
    done: null,
    ...patch,
  };
}

/** Turn one line of a practice into a plain sets-and-reps exercise. Its longer text stays in History and the practice log. */
export function simplifyExercise(e: Exercise, blocks: readonly Block[], curriculum: Curriculum | null | undefined): Block {
  const first = blocks.find((b) => b.id === e.id)!;
  const mine = blocks.filter((b) => e.ids.includes(b.id));
  const key = curriculum?.themes.find((t) => t.id === e.theme.id);
  return emptyBlock({
    id: first.id,
    start: first.start,
    scope: e.weapons.length ? "weapon" : "shared",
    weapons: [...e.weapons],
    category: key ? typeForTheme(key.key, key.weapon) : first.category,
    title: e.name.slice(0, 200),
    summary: e.description,
    sets: e.sets.slice(0, 60),
    reps: e.reps.slice(0, 60),
    repsNote: e.repsNote,
    links: e.links.map((l) => ({ ...l })),
    themeId: e.theme.id,
    categoryId: e.category?.id ?? null,
    privateNotes: [...new Set(mine.map((b) => b.privateNotes.trim()).filter(Boolean))].join("\n"),
    done: e.done ?? null,
    source: first.source,
  });
}

/** Put the exercises in this order and renumber them. Blocks that are not exercises (older logistics) go last. */
export function arrange(blocks: readonly Block[], order: readonly Pick<Exercise, "ids">[]): Block[] {
  const at = new Map<string, number>();
  order.forEach((e, i) => e.ids.forEach((id) => at.set(id, i)));
  const rest = blocks.filter((b) => !at.has(b.id)).sort((a, b) => a.start - b.start);
  rest.forEach((b, i) => at.set(b.id, order.length + i));
  return [...blocks].map((b) => (b.start === at.get(b.id) ? b : { ...b, start: at.get(b.id)! })).sort((a, b) => a.start - b.start);
}

/** Nothing was written in this row, so it is neither saved nor shown. */
export const isBlank = (b: Block): boolean => !isDetailed(b) && !(b.title.trim() || b.summary.trim() || b.sets.trim() || b.reps.trim() || b.repsNote.trim() || b.privateNotes.trim() || b.links.length);

/** Change the grouped view (move a theme, a subcategory or an exercise), then store that order. */
function regroup(blocks: readonly Block[], curriculum: Curriculum | null | undefined, change: (groups: ThemeGroup[]) => void = () => {}): Block[] {
  const groups = groupByTheme(toExercises(blocks, curriculum));
  change(groups);
  return arrange(
    blocks,
    groups.flatMap((g) => g.subs.flatMap((s) => s.exercises)),
  );
}

function swap<T>(list: T[], i: number, dir: -1 | 1) {
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
}

/** Adds exercises after another one, or at the end of their theme. */
export function insertBlocks(blocks: readonly Block[], added: readonly Block[], curriculum: Curriculum | null | undefined, after?: string | null): Block[] {
  const order: Array<{ id: string; ids: string[] }> = inGroupOrder(toExercises(blocks, curriculum)).map((e) => ({ id: e.id, ids: e.ids }));
  const at = after ? order.findIndex((e) => e.id === after) : -1;
  order.splice(at < 0 ? order.length : at + 1, 0, ...added.map((b) => ({ id: b.id, ids: [b.id] })));
  return regroup(arrange([...blocks, ...added], order), curriculum);
}

/** Changes one exercise. One from the older format becomes a plain sets-and-reps exercise first. */
export function patchExercise(blocks: readonly Block[], id: string, patch: Partial<Block>, curriculum: Curriculum | null | undefined): Block[] {
  const e = toExercises(blocks, curriculum).find((x) => x.id === id);
  if (!e) return [...blocks];
  if (!e.detailed && e.ids.length === 1) return blocks.map((b) => (b.id === id ? { ...b, ...patch } : b));
  const short = { ...simplifyExercise(e, blocks, curriculum), ...patch };
  return blocks.filter((b) => b.id === id || !e.ids.includes(b.id)).map((b) => (b.id === id ? short : b));
}

/** One step up or down among the exercises it is listed with. */
export const moveExercise = (blocks: readonly Block[], id: string, dir: -1 | 1, curriculum: Curriculum | null | undefined): Block[] =>
  regroup(blocks, curriculum, (groups) => {
    for (const s of groups.flatMap((g) => g.subs)) swap(s.exercises, s.exercises.findIndex((e) => e.id === id), dir);
  });

export const moveTheme = (blocks: readonly Block[], key: string, dir: -1 | 1, curriculum: Curriculum | null | undefined): Block[] =>
  regroup(blocks, curriculum, (groups) => swap(groups, groups.findIndex((g) => g.theme.key === key), dir));

/** Moves a subcategory inside its theme. Exercises without one always stay first. */
export const moveCategory = (blocks: readonly Block[], categoryId: string, dir: -1 | 1, curriculum: Curriculum | null | undefined): Block[] =>
  regroup(blocks, curriculum, (groups) => {
    for (const g of groups) {
      const i = g.subs.findIndex((s) => s.category?.id === categoryId);
      if (i >= 0 && g.subs[i + dir]?.category) swap(g.subs, i, dir);
    }
  });

/** Who an exercise is for, as stored: nobody or every weapon picked means everyone. */
export function whoPatch(weapons: readonly Weapon[]): Pick<Block, "scope" | "weapons"> {
  const some = WEAPONS.filter((w) => weapons.includes(w));
  return some.length && some.length < WEAPONS.length ? { scope: "weapon", weapons: some } : { scope: "shared", weapons: [] };
}

/** Filing under a theme. One weapon's own theme is for that weapon, unless the coach already said who it is for. */
export function themePatch(theme: Pick<CurriculumTheme, "id" | "key" | "weapon"> | null, categoryId: string | null, weapons: readonly Weapon[] = []): Partial<Block> {
  if (!theme) return { themeId: null, categoryId: null, category: "other", ...whoPatch(weapons) };
  return { themeId: theme.id, categoryId, category: typeForTheme(theme.key, theme.weapon), ...whoPatch(theme.weapon !== "all" && !weapons.length ? [theme.weapon] : weapons) };
}

/** A new block from an exercise the team already has (an earlier practice, the library, the prevention page). */
export function blockFromText(e: ExerciseText & { weapons: readonly Weapon[]; themeId: string | null; categoryId: string | null }, curriculum: Curriculum | null | undefined, patch: Partial<Block> = {}): Block {
  return emptyBlock({
    title: e.name.slice(0, 200),
    summary: e.description,
    sets: e.sets,
    reps: e.reps,
    repsNote: e.repsNote,
    links: e.links.map((l) => ({ ...l })),
    ...themePatch(indexCurriculum(curriculum).theme(e.themeId), e.categoryId, e.weapons),
    ...patch,
  });
}

/** The whole practice as sets and reps: one block per exercise, nothing else. */
export function simplifyBlocks(blocks: readonly Block[], curriculum: Curriculum | null | undefined): Block[] {
  const list = inGroupOrder(toExercises(blocks, curriculum));
  return list.map((e, i) => ({ ...(e.detailed || e.ids.length > 1 ? simplifyExercise(e, blocks, curriculum) : blocks.find((b) => b.id === e.id)!), start: i }));
}

/** Something in this practice is still stored in the older format. */
export const hasDetailed = (blocks: readonly BlockLike[]): boolean => blocks.some((b) => isDetailed(b) || !themeOf(b, null));

// ---------------------------------------------------------------------------
// Wording
// ---------------------------------------------------------------------------
/** "3 × 10", "3 sets", "10 each side". Non-breaking spaces keep a number and its unit on one line. */
export function doseText(e: Pick<ExerciseText, "sets" | "reps">): string {
  const { sets, reps } = e;
  if (sets && reps) return `${sets}\u00a0×\u00a0${reps}`;
  if (sets) return /^\d+$/.test(sets) ? `${sets}\u00a0${sets === "1" ? "set" : "sets"}` : sets;
  return /^\d+$/.test(reps) ? `${reps}\u00a0${reps === "1" ? "rep" : "reps"}` : reps;
}

const amount = (n: number, one: string, more: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : more}`;
export const countExercises = (n: number): string => amount(n, "exercise", "exercises");
export const countSets = (n: number): string => amount(n, "set", "sets");
