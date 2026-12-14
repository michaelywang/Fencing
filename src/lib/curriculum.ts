/**
 * Curriculum: themes (per weapon or for all weapons) and their categories,
 * and the roll-up of practice drills into those themes. Pure and client-safe.
 *
 * Counting rule (kept deliberately simple): every drill (practice block)
 * mapped to a theme counts as ONE drill — no weights or points. Past drills
 * count as "done" unless the coach logged them as skipped; future drills
 * count as "planned". Canceled practices count nothing.
 */
import { WEAPONS, type Weapon, type WeaponFilter } from "./weapons";

export type ThemeWeapon = "all" | Weapon;
export const THEME_WEAPONS: ThemeWeapon[] = ["all", ...WEAPONS];
export const THEME_WEAPON_LABEL: Record<ThemeWeapon, string> = { all: "All weapons", foil: "Foil", epee: "Épée", saber: "Saber" };

export interface CurriculumCategory {
  id: string;
  themeId: string;
  key: string;
  name: string;
  description: string;
  sortOrder: number;
  archived: boolean;
}

export interface CurriculumTheme {
  id: string;
  weapon: ThemeWeapon;
  key: string;
  name: string;
  description: string;
  color: string;
  sortOrder: number;
  archived: boolean;
  categories: CurriculumCategory[];
}

export interface Curriculum {
  themes: CurriculumTheme[];
}

export interface CurriculumIndex {
  theme: (id: string | null | undefined) => CurriculumTheme | null;
  category: (id: string | null | undefined) => CurriculumCategory | null;
  /** Active themes usable for a block in these lanes (all-weapons themes + the weapons' own). */
  themesFor: (weapons: readonly Weapon[] | "shared") => CurriculumTheme[];
}

export function indexCurriculum(c: Curriculum | null | undefined): CurriculumIndex {
  const themes = c?.themes ?? [];
  const byTheme = new Map(themes.map((t) => [t.id, t]));
  const byCat = new Map(themes.flatMap((t) => t.categories.map((k) => [k.id, k] as const)));
  return {
    theme: (id) => (id ? byTheme.get(id) ?? null : null),
    category: (id) => (id ? byCat.get(id) ?? null : null),
    themesFor: (weapons) =>
      themes
        .filter((t) => !t.archived)
        .filter((t) => t.weapon === "all" || (weapons !== "shared" && weapons.includes(t.weapon as Weapon)))
        .sort((a, b) => THEME_WEAPONS.indexOf(a.weapon) - THEME_WEAPONS.indexOf(b.weapon) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
  };
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "theme"
  );
}

// ---------------------------------------------------------------------------
// Roll-up
// ---------------------------------------------------------------------------
/** Block categories that are logistics, not drills (never counted as "unmapped drills"). */
const NON_DRILL = new Set(["break", "equipment", "closing"]);

export interface TallyBlock {
  scope: "shared" | "weapon";
  weapons: readonly Weapon[];
  start: number;
  title: string;
  category?: string;
  themeId?: string | null;
  categoryId?: string | null;
  done?: boolean | null;
}

export interface TallyEvent {
  date: string;
  kind: string;
  status: string;
  blocks: readonly TallyBlock[];
}

export interface Count {
  done: number;
  planned: number;
}

export interface CategoryTally extends Count {
  categoryId: string | null; // null = theme only, no category
}

export interface ThemeTally extends Count {
  themeId: string;
  categories: CategoryTally[];
}

export interface LaneTally extends Count {
  lane: ThemeWeapon;
  themes: ThemeTally[];
}

export interface Tally extends Count {
  weapon: WeaponFilter;
  lanes: LaneTally[];
  /** Drills not mapped to a theme yet. */
  unmapped: Count;
  practices: number;
}

export type Tallies = Record<WeaponFilter, Tally>;

const add = (c: Count, done: boolean) => (done ? c.done++ : c.planned++);

/** Which weapons take part in a block (shared = everyone). */
const participants = (b: TallyBlock): readonly Weapon[] => (b.scope === "shared" ? WEAPONS : b.weapons);

export function computeTally(events: readonly TallyEvent[], curriculum: Curriculum | null | undefined, opts: { today: string; weapon: WeaponFilter }): Tally {
  const idx = indexCurriculum(curriculum);
  const laneMap = new Map<ThemeWeapon, LaneTally>();
  const lane = (w: ThemeWeapon) => {
    let l = laneMap.get(w);
    if (!l) laneMap.set(w, (l = { lane: w, done: 0, planned: 0, themes: [] }));
    return l;
  };
  const tally: Tally = { weapon: opts.weapon, lanes: [], done: 0, planned: 0, unmapped: { done: 0, planned: 0 }, practices: 0 };
  for (const ev of events) {
    if (ev.status === "canceled") continue;
    if (ev.kind !== "practice" && ev.kind !== "recovery") continue;
    tally.practices++;
    const past = ev.date < opts.today;
    const seenShared = new Set<string>();
    for (const b of ev.blocks) {
      if (opts.weapon !== "all" && !participants(b).includes(opts.weapon)) continue;
      if (past && b.done === false) continue; // logged as skipped
      const done = past ? true : b.done === true;
      const theme = idx.theme(b.themeId);
      if (!theme) {
        if (!NON_DRILL.has(b.category ?? "")) add(tally.unmapped, done);
        continue;
      }
      // A weapon-specific theme only counts for its weapon.
      if (theme.weapon !== "all" && opts.weapon !== "all" && theme.weapon !== opts.weapon) continue;
      // Parallel copies of the same all-weapons drill (one per squad) count once in the overall view.
      if (theme.weapon === "all" && opts.weapon === "all") {
        const key = `${b.start}|${b.themeId}|${b.categoryId ?? ""}|${b.title.trim().toLowerCase()}`;
        if (seenShared.has(key)) continue;
        seenShared.add(key);
      }
      const l = lane(theme.weapon);
      let t = l.themes.find((x) => x.themeId === theme.id);
      if (!t) l.themes.push((t = { themeId: theme.id, done: 0, planned: 0, categories: [] }));
      const catId = idx.category(b.categoryId)?.themeId === theme.id ? (b.categoryId ?? null) : null;
      let c = t.categories.find((x) => x.categoryId === catId);
      if (!c) t.categories.push((c = { categoryId: catId, done: 0, planned: 0 }));
      add(c, done);
      add(t, done);
      add(l, done);
      add(tally, done);
    }
  }
  const order = (id: string) => idx.theme(id)?.sortOrder ?? 999;
  const catOrder = (id: string | null) => (id ? idx.category(id)?.sortOrder ?? 999 : 1000);
  tally.lanes = THEME_WEAPONS.filter((w) => laneMap.has(w)).map((w) => {
    const l = laneMap.get(w)!;
    l.themes.sort((a, b) => order(a.themeId) - order(b.themeId));
    for (const t of l.themes) t.categories.sort((a, b) => catOrder(a.categoryId) - catOrder(b.categoryId));
    return l;
  });
  return tally;
}

/** One tally per weapon filter (All, Foil, Épée, Saber) so the picker can switch instantly. */
export function computeTallies(events: readonly TallyEvent[], curriculum: Curriculum | null | undefined, today: string): Tallies {
  return {
    all: computeTally(events, curriculum, { today, weapon: "all" }),
    foil: computeTally(events, curriculum, { today, weapon: "foil" }),
    epee: computeTally(events, curriculum, { today, weapon: "epee" }),
    saber: computeTally(events, curriculum, { today, weapon: "saber" }),
  };
}

// ---------------------------------------------------------------------------
// Levels (season progress): drills done in a theme over the season.
// ---------------------------------------------------------------------------
export const LEVELS = [
  { min: 0, name: "Not started" },
  { min: 1, name: "Introduced" },
  { min: 5, name: "Practicing" },
  { min: 12, name: "Reinforced" },
  { min: 25, name: "Competition-ready" },
] as const;

export function levelFor(done: number) {
  let i = 0;
  for (let k = 0; k < LEVELS.length; k++) if (done >= LEVELS[k].min) i = k;
  const next = LEVELS[i + 1] ?? null;
  const from = LEVELS[i].min;
  return {
    index: i,
    name: LEVELS[i].name,
    next: next ? { name: next.name, at: next.min, remaining: next.min - done } : null,
    /** 0..1 progress toward the next level (1 at the top level). */
    progress: next ? Math.max(0, Math.min(1, (done - from) / (next.min - from))) : 1,
  };
}

// ---------------------------------------------------------------------------
// Suggestions: map an unmapped drill to a theme by keywords (coach reviews).
// ---------------------------------------------------------------------------
interface Rule {
  weapon: ThemeWeapon;
  theme: string;
  category?: string;
  words: RegExp;
  /** Ambiguous words: only trust them in the drill's title. */
  titleOnly?: boolean;
}

const RULES: Rule[] = [
  // foil
  { weapon: "foil", theme: "counterattack-countertime", category: "countertime", words: /countertime|counter-time|second intention/ },
  { weapon: "foil", theme: "counterattack-countertime", category: "deceive-the-take", words: /deceiv|deception of (the )?(take|parry)/ },
  { weapon: "foil", theme: "counterattack-countertime", category: "stop-hit", words: /counter ?attack|stop[- ]?hit|stop/ },
  { weapon: "foil", theme: "close-work-renewals-line", category: "renewals", words: /remise|redouble|renew/ },
  { weapon: "foil", theme: "close-work-renewals-line", category: "infighting", words: /infight|close (work|quarters|range)/ },
  { weapon: "foil", theme: "close-work-renewals-line", category: "line", words: /point in line|(establish|displac)\w* (the )?line|line (taking|establish)/ },
  { weapon: "foil", theme: "beats-parries-ripostes", category: "counter-riposte", words: /counter[- ]riposte/ },
  { weapon: "foil", theme: "beats-parries-ripostes", category: "parry-riposte", words: /parry|parries|riposte/ },
  { weapon: "foil", theme: "beats-parries-ripostes", category: "beat-attack", words: /\bbeat/ },
  { weapon: "foil", theme: "march-initiative", category: "attack-on-preparation", words: /attack on (the )?prep|on preparation|attack.{0,12}prep/ },
  { weapon: "foil", theme: "march-initiative", category: "compound-finish", words: /compound|disengage|feint|double/ },
  { weapon: "foil", theme: "march-initiative", category: "direct-finish", words: /march|initiative|direct/ },
  { weapon: "foil", theme: "distance-first-attack", category: "free-the-tip", words: /search|free (the )?tip/ },
  { weapon: "foil", theme: "distance-first-attack", category: "make-it-fall-short", words: /fall short|short|pull distance|draw/ },
  { weapon: "foil", theme: "distance-first-attack", category: "extension-lunge", words: /distance|lunge|extension|measure|first (action|attack)|point/ },
  // épée
  { weapon: "epee", theme: "counterattack-doubles", category: "doubles", words: /double/ },
  { weapon: "epee", theme: "counterattack-doubles", category: "countertime", words: /countertime|counter-time/ },
  { weapon: "epee", theme: "counterattack-doubles", category: "stop-to-arm", words: /counter ?attack|stop[- ]?hit|stop/ },
  { weapon: "epee", theme: "blade-takes", category: "croise", words: /croise|croisé/ },
  { weapon: "epee", theme: "blade-takes", category: "bind-envelopment", words: /bind|envelop|prise|take the blade|\btake\b/ },
  { weapon: "epee", theme: "blade-takes", category: "beat", words: /\bbeat|parry|riposte/ },
  { weapon: "epee", theme: "tactics-clock", category: "second-intention", words: /second intention|bait|invite/ },
  { weapon: "epee", theme: "tactics-clock", category: "leading-trailing", words: /clock|score|lead|trail|tactic|choice/ },
  { weapon: "epee", theme: "distance-advanced-target", category: "foot-knee", words: /foot|toe|knee|leg/ },
  { weapon: "epee", theme: "distance-advanced-target", category: "hand-arm", words: /hand|arm|wrist|forearm|advanced target/ },
  { weapon: "epee", theme: "point-control", category: "target-changes", words: /target|body/ },
  { weapon: "epee", theme: "point-control", category: "covered-extension", words: /point|extension|cover/ },
  { weapon: "epee", theme: "distance-advanced-target", category: "fall-short", words: /distance|short|measure/ },
  // saber
  { weapon: "saber", theme: "box-and-start", category: "box-timing", words: /\bbox|simultaneous/ },
  { weapon: "saber", theme: "box-and-start", category: "starts", words: /\bstarts?\b|off the line/, titleOnly: true },
  { weapon: "saber", theme: "attack-in-preparation", category: "countertime", words: /countertime|counter-time/ },
  { weapon: "saber", theme: "attack-in-preparation", category: "stop-cut", words: /stop[- ]?cut|counter ?attack|stop/ },
  { weapon: "saber", theme: "attack-in-preparation", category: "attack-in-prep", words: /attack in prep|in preparation|\bprep/ },
  { weapon: "saber", theme: "defense-distance", category: "distance-pull", words: /pull|short|distance|retake/ },
  { weapon: "saber", theme: "defense-distance", category: "parry-riposte", words: /parry|parries|riposte|defen/ },
  { weapon: "saber", theme: "attack-on-the-march", category: "beat-attack", words: /\bbeat/ },
  { weapon: "saber", theme: "attack-on-the-march", category: "compound-attack", words: /compound|feint|disengage/ },
  { weapon: "saber", theme: "speed-finishing", category: "fleche-flunge", words: /fl[eè]che|flunge/ },
  { weapon: "saber", theme: "attack-on-the-march", category: "direct-attack", words: /direct|attack|march|cut/ },
  // everyone
  { weapon: "all", theme: "bouting-competition", category: "refereeing-rules", words: /referee|refereeing|\brules\b|right of way/, titleOnly: true },
  { weapon: "all", theme: "bouting-competition", category: "meet-prep", words: /meet prep|competition prep|lineup|team event|relay/ },
  { weapon: "all", theme: "bouting-competition", category: "practice-bouts", words: /bout|pool|fence freely|open fencing|touches/ },
  { weapon: "all", theme: "conditioning", category: "mobility", words: /warm[- ]?up|mobility|stretch|cool ?down|readiness/ },
  { weapon: "all", theme: "conditioning", category: "plyometrics-speed", words: /plyo|sprint|agility|speed|jump|cardio|run/ },
  { weapon: "all", theme: "conditioning", category: "strength", words: /strength|conditioning|lift|weight|core|stability/ },
  { weapon: "all", theme: "footwork-distance", category: "lunge-recovery", words: /lunge|recover/ },
  { weapon: "all", theme: "footwork-distance", category: "acceleration", words: /accelerat|explosive|check step/ },
  { weapon: "all", theme: "footwork-distance", category: "rhythm", words: /footwork|ladder|advance|retreat|rhythm|line drill/ },
];

export interface Suggestion {
  themeId: string;
  categoryId: string | null;
}

/**
 * Best-guess theme for a drill from its title and text. Weapon drills look at
 * their weapon's themes first, then the all-weapons themes.
 */
export function suggestTheme(
  b: { scope: "shared" | "weapon"; weapons: readonly Weapon[]; title: string; category?: string; summary?: string; steps?: readonly string[]; cues?: readonly string[] },
  curriculum: Curriculum,
): Suggestion | null {
  if (NON_DRILL.has(b.category ?? "")) return null;
  const text = [b.title, b.summary ?? "", ...(b.cues ?? []), ...(b.steps ?? []).slice(0, 2)].join(" \n ").toLowerCase();
  const titleText = b.title.toLowerCase();
  const weapons: ThemeWeapon[] = b.scope === "shared" || b.weapons.length !== 1 ? ["all"] : [b.weapons[0], "all"];
  const active = curriculum.themes.filter((t) => !t.archived);
  const pick = (r: Rule): Suggestion | null => {
    const theme = active.find((t) => t.weapon === r.weapon && t.key === r.theme);
    if (!theme) return null;
    const cat = r.category ? theme.categories.find((c) => !c.archived && c.key === r.category) : null;
    return { themeId: theme.id, categoryId: cat?.id ?? null };
  };
  // Block types that clearly belong to the all-weapons themes.
  if (b.category === "conditioning" || b.category === "warmup") {
    const r = RULES.find((x) => x.weapon === "all" && x.theme === "conditioning" && x.words.test(text)) ?? RULES.find((x) => x.weapon === "all" && x.theme === "conditioning" && x.category === (b.category === "warmup" ? "mobility" : "strength"));
    return r ? pick(r) : null;
  }
  if (b.category === "bouting") {
    const r = RULES.find((x) => x.weapon === "all" && x.theme === "bouting-competition" && x.words.test(x.titleOnly ? titleText : text)) ?? RULES.find((x) => x.category === "practice-bouts");
    return r ? pick(r) : null;
  }
  if (b.category === "footwork") {
    const r = RULES.find((x) => x.weapon === "all" && x.theme === "footwork-distance" && x.words.test(titleText)) ?? RULES.find((x) => x.weapon === "all" && x.category === "rhythm");
    return r ? pick(r) : null;
  }
  for (const w of weapons) {
    // the title is the strongest signal; fall back to the instructions
    for (const [source, isTitle] of [
      [titleText, true],
      [text, false],
    ] as const) {
      const r = RULES.find((x) => x.weapon === w && (isTitle || !x.titleOnly) && x.words.test(source));
      if (r) {
        const s = pick(r);
        if (s) return s;
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Season heat map: drills per theme per week (shows gaps in reinforcement).
// ---------------------------------------------------------------------------
export interface MatrixRow {
  themeId: string;
  lane: ThemeWeapon;
  counts: number[];
  total: number;
}

export interface WeeklyMatrix {
  weeks: string[];
  rows: Record<WeaponFilter, MatrixRow[]>;
}

/**
 * Drills per theme for each week (Monday dates in `weeks`). Every active theme
 * relevant to the weapon filter gets a row, including themes with no drills.
 */
export function computeWeeklyMatrix(
  events: readonly TallyEvent[],
  curriculum: Curriculum | null | undefined,
  today: string,
  weeks: readonly string[],
  addDaysFn: (d: string, n: number) => string,
): WeeklyMatrix {
  const filters: WeaponFilter[] = ["all", ...WEAPONS];
  const active = (curriculum?.themes ?? []).filter((t) => !t.archived);
  const rows = {} as Record<WeaponFilter, MatrixRow[]>;
  for (const wf of filters) {
    const lanes: ThemeWeapon[] = wf === "all" ? THEME_WEAPONS : ["all", wf];
    rows[wf] = active
      .filter((t) => lanes.includes(t.weapon))
      .sort((a, b) => THEME_WEAPONS.indexOf(a.weapon) - THEME_WEAPONS.indexOf(b.weapon) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map((t) => ({ themeId: t.id, lane: t.weapon, counts: weeks.map(() => 0), total: 0 }));
  }
  weeks.forEach((w, i) => {
    const end = addDaysFn(w, 6);
    const inWeek = events.filter((e) => e.date >= w && e.date <= end);
    if (!inWeek.length) return;
    const t = computeTallies(inWeek, curriculum, today);
    for (const wf of filters) {
      const byTheme = new Map(rows[wf].map((r) => [r.themeId, r]));
      for (const lane of t[wf].lanes) {
        for (const th of lane.themes) {
          const r = byTheme.get(th.themeId);
          if (!r) continue;
          r.counts[i] += th.done + th.planned;
          r.total += th.done + th.planned;
        }
      }
    }
  });
  return { weeks: [...weeks], rows };
}
