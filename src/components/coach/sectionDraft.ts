import type { HubLink } from "@/lib/hub/links";
import type { CoachSection, DiagramKey, SectionExercise, SectionInput } from "@/lib/hub/pages";

/** A page section as a coach edits it (videos by their web address). */
export interface SectionDraft {
  title: string;
  body: string;
  links: HubLink[];
  videos: Array<{ title: string; url: string }>;
  exercises: SectionExercise[];
  diagrams: DiagramKey[];
  coachNote: string;
}

export const toDraft = (s: CoachSection | null): SectionDraft => ({
  title: s?.title ?? "",
  body: s?.body ?? "",
  links: s?.links ?? [],
  videos: s?.videos.map((v) => ({ title: v.title, url: `https://www.youtube.com/watch?v=${v.id}` })) ?? [],
  exercises: s?.exercises ?? [],
  diagrams: s?.diagrams ?? [],
  coachNote: s?.coachNote ?? "",
});

export const blankExercise = (group = ""): SectionExercise => ({ group, name: "", description: "", sets: "", reps: "", repsNote: "", video: "" });

/** Without the rows nobody filled in. */
export const tidy = (d: SectionDraft): SectionDraft => ({
  ...d,
  links: d.links.filter((l) => l.label.trim() || l.url.trim()),
  videos: d.videos.filter((v) => v.title.trim() || v.url.trim()),
  exercises: d.exercises.filter((e) => [e.name, e.description, e.sets, e.reps, e.repsNote, e.video].some((v) => v.trim())),
});

/** What the server is sent to save a section as it stands, on or off the public site. */
export const asInput = (s: CoachSection, published: boolean, patch: Partial<SectionDraft> = {}) => ({ ...toDraft(s), ...patch, published });

/** A section with nothing to show would be an empty heading on the public page. */
export const isEmpty = (s: Pick<SectionInput, "body" | "links" | "videos" | "exercises" | "diagrams">) => !s.body.trim() && !s.links.length && !s.videos.length && !s.exercises.length && !s.diagrams.length;

const count = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? "" : "s"}` : "");
/** "5 exercises, 1 link" */
export const contents = (s: CoachSection): string => [count(s.exercises.length, "exercise"), count(s.videos.length, "video"), count(s.links.length, "link")].filter(Boolean).join(", ");
