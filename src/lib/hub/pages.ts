/** Editable page sections (Learn Fencing, Team Guide, Team Life, Resources, Home quick links). */
import { z } from "zod";
import { line, rich } from "../schemas";
import { youTubeId } from "../text";
import { hubLinkSchema, type HubLink } from "./links";

export const HUB_PAGES = ["guide", "life", "learn", "resources", "home"] as const;
export type HubPage = (typeof HUB_PAGES)[number];
export const HUB_PAGE_LABEL: Record<HubPage, string> = {
  guide: "Team Guide",
  life: "Team Life",
  learn: "Learn Fencing",
  resources: "Resources",
  home: "Home quick links",
};
export const HUB_PAGE_HINT: Record<HubPage, string> = {
  guide: "How the team runs. Each section is a card on the Team Guide page.",
  life: "Events, fundraising and spirit wear. Upcoming team events and Team Life posts are listed above these by themselves.",
  learn: "The sport explained. Each section is its own topic page.",
  resources: "Link groups on the Resources tab, next to Results.",
  home: "Buttons at the bottom of Home. Each one uses its title and its first link. Without a link, it isn't shown.",
};
/** Public address of a section. */
export const sectionHref = (page: HubPage, key: string): string =>
  page === "learn" ? `/learn/${key}` : page === "resources" ? `/results?tab=resources#${key}` : page === "home" ? "/" : `/${page}#${key}`;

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

export const sectionInputSchema = z.object({
  title: line(120).refine((s) => s.trim().length > 0, "Give the section a title").transform((s) => s.trim()),
  body: rich(20_000).default(""),
  links: z.array(hubLinkSchema).max(12).default([]),
  videos: z.array(videoSchema).max(6).default([]),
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
