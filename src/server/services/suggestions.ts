import "server-only";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { events, pageSections } from "@/server/db/schema";
import { isISODate } from "@/lib/dates";
import { findTheme } from "@/lib/curriculum";
import { INJURY_THEME, exerciseText, inGroupOrder, themeOf, toExercises } from "@/lib/exercises";
import { sectionExerciseText } from "@/lib/hub/pages";
import { displayTitle } from "@/lib/practice";
import type { KnownExercises } from "@/lib/suggest";
import { badRequest } from "@/server/errors";
import { getCurriculum } from "./curriculum";
import { rowToDoc } from "./events";
import { isUuid } from "./ids";
import { listDrills } from "./library";

/** How many practices around the date are offered for copying. */
const PRACTICES = 30;

/**
 * Exercises a coach can add to a practice without typing them again: the
 * track's practices closest to the date, the exercise library, and the
 * injury prevention page. Coach pages only.
 */
export async function knownExercises(input: { trackId: string | null; date: string | null; except?: string | null }): Promise<KnownExercises> {
  if (!input.trackId || !isUuid(input.trackId)) throw badRequest("Choose a planning track.");
  if (!input.date || !isISODate(input.date)) throw badRequest("Invalid date.");
  const db = getDb();
  const [curriculum, drills, sections, rows] = await Promise.all([
    getCurriculum(),
    listDrills({ trackId: input.trackId }),
    db
      .select({ key: pageSections.key, title: pageSections.title, exercises: pageSections.exercises })
      .from(pageSections)
      .where(and(eq(pageSections.page, "prevent"), eq(pageSections.published, true)))
      .orderBy(pageSections.sortOrder, pageSections.title),
    db
      .select()
      .from(events)
      .where(
        and(
          eq(events.trackId, input.trackId),
          isNull(events.deletedAt),
          inArray(events.kind, ["practice", "recovery"]),
          ne(events.status, "canceled"),
          input.except && isUuid(input.except) ? ne(events.id, input.except) : undefined,
          sql`jsonb_array_length(coalesce(${events.content}->'blocks', '[]'::jsonb)) > 0`,
        ),
      )
      .orderBy(sql`abs(${events.date} - ${input.date}::date)`)
      .limit(PRACTICES),
  ]);
  return {
    practices: rows
      .map((row) => {
        const doc = rowToDoc(row);
        const exercises = inGroupOrder(toExercises(doc.blocks, curriculum))
          .filter((e) => e.name)
          .map((e) => ({ name: e.name, description: e.description, sets: e.sets, reps: e.reps, repsNote: e.repsNote, links: e.links, weapons: e.weapons, themeId: e.theme.id, categoryId: e.category?.id ?? null }));
        return { id: row.id, date: doc.date, title: displayTitle(doc), exercises };
      })
      .filter((p) => p.exercises.length > 0)
      .sort((a, b) => b.date.localeCompare(a.date)),
    library: drills.map((d) => {
      const block = { ...d.details, title: d.title, category: d.category, notes: "" };
      const at = themeOf(block, curriculum);
      return { ...exerciseText(block), weapons: d.weapons, themeId: at?.theme.id ?? null, categoryId: at?.category?.id ?? null, drillId: d.id, version: d.version };
    }),
    prevention: sections
      .map((s) => {
        // A body area belongs to the subcategory with its name (or, for the starting pages, its key).
        const named = findTheme(curriculum, INJURY_THEME.key, s.title);
        const at = named?.category ? named : findTheme(curriculum, INJURY_THEME.key, s.key);
        return {
          title: s.title,
          exercises: s.exercises.map((x) => {
            const { name, description, sets, reps, repsNote, links } = sectionExerciseText(x);
            return { name, description, sets, reps, repsNote, links, weapons: [], themeId: at?.theme.id ?? null, categoryId: at?.category?.id ?? null };
          }),
        };
      })
      .filter((a) => a.exercises.length > 0)
      // An exercise that is on the page twice is offered from its body area, with that subcategory.
      .sort((a, b) => Number(!a.exercises[0].categoryId) - Number(!b.exercises[0].categoryId)),
  };
}
