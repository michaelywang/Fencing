/**
 * DEMONSTRATION CONTENT: fictional, clearly labeled, removable.
 * Dates are set relative to the day the demo is loaded, so the whole workflow
 * can be tried right away. Nothing here is a real GL booking, opponent or student.
 */
import type { Weapon } from "@/lib/weapons";

export interface DemoExercise {
  /** Theme and subcategory, by key. */
  at: readonly [theme: string, category: string];
  name: string;
  description?: string;
  sets?: string;
  reps?: string;
  /** Footnote: what one rep is. */
  repsNote?: string;
  /** Left out = everyone. */
  weapons?: readonly Weapon[];
}

/** The demo exercise library. Practices below pick from it. */
export const DEMO_EXERCISES = {
  jog: { at: ["warm-up", "general"], name: "Jog and side shuffle", sets: "2", reps: "1", repsNote: "1 rep = up and down the gym once" },
  swings: { at: ["warm-up", "dynamic-mobility"], name: "Leg swings", description: "Front to back, then side to side.", sets: "2", reps: "10", repsNote: "each leg" },
  patterns: { at: ["footwork-distance", "rhythm"], name: "Advance, advance, retreat", description: "Keep the same height the whole way.", sets: "3", reps: "2", repsNote: "1 rep = the length of a strip" },
  mirror: { at: ["footwork-distance", "rhythm"], name: "Partner mirror", description: "One leads, one keeps the distance.", sets: "3", reps: "2", repsNote: "1 rep = the width of the gym, once for each partner" },
  lunge: { at: ["footwork-distance", "lunge-recovery"], name: "Lunge and recover", description: "Front heel lands first. Recover to en garde.", sets: "3", reps: "8" },
  parry4: { at: ["blade-work", "parry-riposte"], name: "Parry 4, direct riposte", description: "Small parry, point straight to the target.", sets: "3", reps: "10", repsNote: "then switch partners", weapons: ["foil"] },
  counter6: { at: ["blade-work", "parry-riposte"], name: "Counter-6, riposte to the wrist", sets: "3", reps: "10", repsNote: "then switch partners", weapons: ["epee"] },
  parry5: { at: ["blade-work", "parry-riposte"], name: "Parry 5, cut to the flank", sets: "3", reps: "10", repsNote: "then switch partners", weapons: ["saber"] },
  targets: { at: ["blade-work", "point-control"], name: "Wall target ladder", description: "Chest, then mask, then wrist.", sets: "3", reps: "10 hits", weapons: ["foil", "epee"] },
  starts: { at: ["tactics", "distance-timing"], name: "First step off the line", description: "Win the middle, then decide.", sets: "4", reps: "5", weapons: ["saber"] },
  draw: { at: ["tactics", "second-intention"], name: "Show it, draw it, hit it", description: "Give an attack you expect to be parried, then score on the counter-riposte.", sets: "3", reps: "5 touches" },
  pools: { at: ["bouting-competition", "practice-bouts"], name: "Pool bouts to 5", description: "The next fencer referees.", reps: "6 bouts" },
  behind: { at: ["bouting-competition", "meet-prep"], name: "Bouts from 3–4 down", description: "One minute on the clock.", reps: "4 bouts" },
  calves: { at: ["injury-prevention", "ankles-feet"], name: "One-leg heel raise", description: "Slow on the way down.", sets: "2", reps: "12", repsNote: "each leg" },
  plank: { at: ["injury-prevention", "core-back"], name: "Side plank", sets: "2", reps: "20 sec", repsNote: "each side" },
  stretch: { at: ["cool-down", "stretching"], name: "Hip and calf stretch", sets: "1", reps: "30 sec", repsNote: "each side" },
  review: { at: ["cool-down", "review"], name: "One thing that got better", description: "Everyone names one." },
} as const satisfies Record<string, DemoExercise>;

export type DemoKey = keyof typeof DEMO_EXERCISES;

export interface DemoPractice {
  /** Days after the first Monday. */
  day: number;
  title: string;
  exercises: readonly DemoKey[];
  more?: Record<string, unknown>;
}

const OPEN = ["jog", "swings"] as const;
const CLOSE = ["stretch", "review"] as const;

/** Two weeks: ordinary practices, then a meet week with a cancellation. */
export const DEMO_PRACTICES = {
  mon: {
    day: 0,
    title: "Distance and footwork",
    exercises: [...OPEN, "patterns", "mirror", "lunge", "targets", "starts", "pools", "calves", "plank", ...CLOSE],
    more: { announcement: "Demo content: a sample practice for exploring the planner.", equipment: ["Full uniform", "Water bottle"], privateNotes: "Demo private note: lineup ideas stay here and are never shown publicly." },
  },
  tue: { day: 1, title: "Parry and riposte", exercises: [...OPEN, "mirror", "parry4", "counter6", "parry5", "draw", "pools", "plank", ...CLOSE] },
  wed: { day: 2, title: "Second intention", exercises: [...OPEN, "lunge", "parry4", "counter6", "parry5", "draw", "behind", "calves", ...CLOSE] },
  thu: { day: 3, title: "Easy day", exercises: ["swings", "patterns", "targets", "calves", "plank", "stretch"], more: { kind: "recovery", endTime: "17:00", announcement: "Demo: a short, light day." } },
  friDraft: { day: 4, title: "Bouting day (draft)", exercises: [...OPEN, "patterns", "pools", "behind", ...CLOSE], more: { privateNotes: "Demo draft: not published yet, so students can't see it." } },
  meetPrep: { day: 7, title: "Meet preparation", exercises: [...OPEN, "patterns", "lunge", "draw", "behind", "plank", ...CLOSE] },
  light: { day: 8, title: "Light day before the meet", exercises: ["jog", "swings", "mirror", "targets", "starts", "stretch"], more: { announcement: "Demo: bring your meet uniform for an equipment check." } },
  canceled: { day: 10, title: "Easy day after the meet", exercises: ["swings", "calves", "stretch"], more: { kind: "recovery", endTime: "17:00" } },
  edited: { day: 11, title: "One thing from the meet", exercises: [...OPEN, "lunge", "parry4", "counter6", "parry5", "pools", ...CLOSE] },
} as const satisfies Record<string, DemoPractice>;

export const DEMO_TEMPLATE_KEY = "demo-standard-practice";
