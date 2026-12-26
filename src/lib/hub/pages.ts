/** Editable page sections (Resources, Injury Care, Learn Fencing, Team Guide, Team Life, Home quick links). */
import { z } from "zod";
import { numberRange, type ExerciseText } from "../exercises";
import { line, rich } from "../schemas";
import { safeUrl, youTubeId } from "../text";
import { hubLinkSchema, type HubLink } from "./links";

export const HUB_PAGES = ["resources", "prevent", "recover", "guide", "life", "learn", "home"] as const;
export type HubPage = (typeof HUB_PAGES)[number];
export const HUB_PAGE_LABEL: Record<HubPage, string> = {
  resources: "Resources",
  prevent: "Injury prevention",
  recover: "Injury recovery",
  guide: "Team Guide",
  life: "Team Life",
  learn: "Learn Fencing",
  home: "Home quick links",
};
export const HUB_PAGE_HINT: Record<HubPage, string> = {
  resources: "Google Classroom, videos and link groups on the Resources page. The Google Classroom link also gets a button on Home.",
  prevent: "Strength and prehab exercises by body area, on the Injury Care page. They are also suggested when you add an exercise to a practice.",
  recover: "What to do about an injury, on the Injury Care page. The note to see a doctor or the athletic trainer always stays at the top.",
  guide: "How the team runs. Each section is a card on the Team Guide page.",
  life: "Events, fundraising and spirit wear. Upcoming team events and Team Life posts are listed above these by themselves.",
  learn: "The sport explained. Each section is its own topic page.",
  home: "Buttons at the bottom of Home. Each one uses its title and its first link. Without a link, it isn't shown.",
};
/** Public address of a section. */
export const sectionHref = (page: HubPage, key: string): string => {
  if (page === "home") return "/";
  if (page === "learn") return `/learn/${key}`;
  if (page === "prevent" || page === "recover") return `${CARE_HREF[page]}#${key}`;
  return `/${page}#${key}`;
};
/** The two tabs of the Injury Care page. */
export const CARE_HREF = { prevent: "/injury-care", recover: "/injury-care/recover" } as const;
/** Pages whose sections hold a list of exercises. */
export const hasExercises = (page: HubPage): boolean => page === "prevent" || page === "recover";
/** Sections other parts of the site point at. */
export const CLASSROOM_KEY = "google-classroom";
export const GET_HELP_KEY = "get-help";

/** Drawings that are built into the site (see components/diagrams). */
export const DIAGRAMS = ["dual-meet", "targets", "right-of-way", "state-path", "strip", "parries", "tactics-wheel", "cards", "glossary"] as const;
export type DiagramKey = (typeof DIAGRAMS)[number];
export const DIAGRAM_LABEL: Record<DiagramKey, string> = {
  "dual-meet": "Dual meet: 27 bouts",
  targets: "Target areas",
  "right-of-way": "Who gets the point? (step-through)",
  "state-path": "State tournament path",
  strip: "Strip and footwork",
  parries: "Parry positions",
  "tactics-wheel": "Tactics wheel (interactive)",
  cards: "Yellow, red and black cards",
  glossary: "Searchable glossary (one “**Term:** meaning” per line)",
};

export interface HubVideo {
  title: string;
  id: string;
}

const videoSchema = z.object({ title: line(120).default(""), url: z.string().max(500) }).transform((v, ctx) => {
  const id = /^[A-Za-z0-9_-]{11}$/.test(v.url.trim()) ? v.url.trim() : youTubeId(v.url);
  if (!id) {
    ctx.addIssue({ code: "custom", message: "Use a YouTube link" });
    return z.NEVER;
  }
  return { title: v.title.trim() || "Video", id };
});

const exerciseSchema = z.object({
  /** Optional small heading above this exercise and the ones after it ("Step 1: the first days"). */
  group: line(80).default(""),
  name: line(120).refine((s) => s.trim().length > 0, "Give each exercise a name").transform((s) => s.trim()),
  description: line(400).default(""),
  sets: line(60).default(""),
  reps: line(60).default(""),
  repsNote: line(200).default(""),
  video: z
    .string()
    .max(2000)
    .default("")
    .transform((raw, ctx) => {
      const url = raw.trim() ? safeUrl(raw) : "";
      if (url === null) {
        ctx.addIssue({ code: "custom", message: "Use a full web address for the video" });
        return z.NEVER;
      }
      return url;
    }),
});
export type SectionExercise = z.output<typeof exerciseSchema>;

/** The shape the exercise list shows. */
export const sectionExerciseText = (e: SectionExercise): ExerciseText & { group: string } => ({
  group: e.group,
  name: e.name,
  description: e.description,
  sets: numberRange(e.sets),
  reps: numberRange(e.reps),
  repsNote: e.repsNote,
  links: e.video ? [{ label: "", url: e.video }] : [],
});

/** Exercises under their step headings. A heading counts until the next different one. */
export function stepGroups(exercises: readonly SectionExercise[]): Array<{ heading: string | null; rows: Array<ExerciseText & { id: string }> }> {
  const out: ReturnType<typeof stepGroups> = [];
  exercises.forEach((e, i) => {
    const { group, ...text } = sectionExerciseText(e);
    const heading = group.trim() || null;
    if (!out.length || out[out.length - 1].heading !== heading) out.push({ heading, rows: [] });
    out[out.length - 1].rows.push({ id: String(i), ...text });
  });
  return out;
}

export const MAX_LINKS = 30;
export const MAX_VIDEOS = 24;
export const MAX_EXERCISES = 40;

export const sectionInputSchema = z.object({
  title: line(120).refine((s) => s.trim().length > 0, "Give the section a title").transform((s) => s.trim()),
  body: rich(20_000).default(""),
  links: z.array(hubLinkSchema).max(MAX_LINKS).default([]),
  videos: z.array(videoSchema).max(MAX_VIDEOS).default([]),
  exercises: z.array(exerciseSchema).max(MAX_EXERCISES).default([]),
  diagrams: z.array(z.enum(DIAGRAMS)).max(3).default([]),
  published: z.boolean().default(false),
  /** Private note to coaches. Never leaves the coach pages. */
  coachNote: rich(2000).default(""),
});
export type SectionInput = z.output<typeof sectionInputSchema>;

export interface PublicSection {
  key: string;
  title: string;
  body: string;
  links: HubLink[];
  videos: HubVideo[];
  exercises: SectionExercise[];
  diagrams: DiagramKey[];
}

export interface CoachSection extends PublicSection {
  id: string;
  page: HubPage;
  published: boolean;
  coachNote: string;
  version: number;
  updatedAt: string;
  updatedByName: string | null;
}

export interface GlossaryTerm {
  term: string;
  meaning: string;
}

/** "**Term:** meaning" lines → a list; other lines are ignored. */
export function parseGlossary(body: string): GlossaryTerm[] {
  return body
    .split("\n")
    .map((l) => /^\s*(?:[-*•]\s+)?\*\*(.+?):?\*\*:?\s*(.+)$/.exec(l))
    .filter((m): m is RegExpExecArray => Boolean(m))
    .map((m) => ({ term: m[1].trim(), meaning: m[2].trim() }))
    .sort((a, b) => a.term.localeCompare(b.term, "en"));
}
