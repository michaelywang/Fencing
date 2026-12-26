import "server-only";
import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { drills, events, publishLog, seasons, templates, tracks } from "@/server/db/schema";
import { findTheme } from "@/lib/curriculum";
import { addDays, dayOfWeek, startOfWeek, todayInTimeZone } from "@/lib/dates";
import { drillInputFromBlock } from "@/lib/drills";
import { blockFromText } from "@/lib/exercises";
import { newBlockId } from "@/lib/practice";
import type { Block } from "@/lib/schemas";
import type { SessionUser } from "@/server/auth/sessions";
import { audit } from "@/server/audit";
import { DEMO_EXERCISES, DEMO_PRACTICES, DEMO_TEMPLATE_KEY, type DemoExercise, type DemoPractice } from "@/server/demo/content";
import { getCurriculum } from "./curriculum";
import { createEventTx, getEvent, saveEvent } from "./events";
import { publish, publishPhases, setCanceled } from "./publishing";
import { createDrillTx, createPhase, createSeason, createTemplateTx } from "./library";
import { getSettings } from "./settings";

export async function demoStatus() {
  const db = getDb();
  const count = async (table: typeof events | typeof drills | typeof templates | typeof seasons) =>
    (await db.select({ n: sql<number>`count(*)::int` }).from(table).where(eq(table.isDemo, true)))[0]?.n ?? 0;
  return { events: await count(events), drills: await count(drills), templates: await count(templates), seasons: await count(seasons) };
}

/**
 * Deletes every demo row. The demo season is deleted with everything it owns
 * (tracks, events and their history, its live schedule, backups and Trash).
 * Real seasons, tracks and content are untouched.
 */
export async function removeDemoData(actor: SessionUser | null) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const e = await tx.delete(events).where(eq(events.isDemo, true)).returning({ id: events.id, logicalId: events.logicalId });
    // logical identities only demo rows used (outside demo seasons) disappear with their public versions
    const orphanIds = [...new Set(e.map((r) => r.logicalId))];
    for (let i = 0; i < orphanIds.length; i += 500) {
      await tx.execute(sql`
        DELETE FROM logical_events le WHERE le.id IN (${sql.join(orphanIds.slice(i, i + 500).map((id) => sql`${id}`), sql`, `)})
          AND NOT EXISTS (SELECT 1 FROM events ev WHERE ev.logical_id = le.id)`);
    }
    const d = await tx.delete(drills).where(eq(drills.isDemo, true)).returning({ id: drills.id });
    const t = await tx.delete(templates).where(eq(templates.isDemo, true)).returning({ id: templates.id });
    const s = await tx.delete(seasons).where(eq(seasons.isDemo, true)).returning({ id: seasons.id });
    if (e.length) await tx.insert(publishLog).values({ userId: actor?.id ?? null, action: "demo_removed", note: "", eventCount: e.length });
    await audit(tx, actor?.id ?? null, "demo.removed", { events: e.length, drills: d.length, templates: t.length, seasons: s.length });
    return { events: e.length, drills: d.length, templates: t.length, seasons: s.length };
  });
}

/**
 * Loads the demonstration season relative to today. Refuses to load twice.
 * Returns counts of what was created.
 */
export async function loadDemoData(actor: SessionUser) {
  const existing = await demoStatus();
  if (existing.events + existing.drills + existing.templates + existing.seasons > 0) {
    return { alreadyLoaded: true, ...existing };
  }
  const db = getDb();
  const settings = await getSettings(db);
  const today = todayInTimeZone(settings.timezone);
  const dow = dayOfWeek(today); // 0 Sun … 6 Sat
  const weekA = dow >= 1 && dow <= 3 ? startOfWeek(today) : addDays(startOfWeek(today), 7);
  const weekB = addDays(weekA, 7);
  const weekC = addDays(weekA, 14);
  const cms = settings.defaultPracticeLocationId;
  const gl = settings.defaultMeetLocationId;

  // Library: each exercise filed under the coach's own themes.
  const curriculum = await getCurriculum(db);
  const library = new Map<string, Block>();
  await db.transaction(async (tx) => {
    for (const [key, x] of Object.entries<DemoExercise>(DEMO_EXERCISES)) {
      const at = findTheme(curriculum, x.at[0], x.at[1]);
      const block = blockFromText(
        { name: x.name, description: x.description ?? "", sets: x.sets ?? "", reps: x.reps ?? "", repsNote: x.repsNote ?? "", links: [], weapons: x.weapons ?? [], themeId: at?.theme.id ?? null, categoryId: at?.category?.id ?? null },
        curriculum,
      );
      const drill = await createDrillTx(tx, actor, drillInputFromBlock(block), { externalRef: `demo-${key}`, isDemo: true });
      library.set(key, { ...block, source: { drillId: drill.id, version: drill.version, copiedAt: new Date().toISOString(), title: drill.title } });
    }
  });

  // Season + phases
  const season = await createSeason(actor, { name: "DEMO Season (sample data — safe to remove)", startDate: addDays(weekA, -7), endDate: addDays(weekA, 7 * 17), notes: "Fictional demonstration season." }, { isDemo: true });
  const phaseDefs = [
    { name: "Foundations (demo)", from: -7, to: 7 * 3 - 1, color: "sky", focus: "Footwork, distance, and simple parry-riposte. Build habits and conditioning." },
    { name: "Build (demo)", from: 7 * 3, to: 7 * 7 - 1, color: "emerald", focus: "Compound actions, timing, and situational bouting." },
    { name: "Competition (demo)", from: 7 * 7, to: 7 * 13 - 1, color: "amber", focus: "Meet-week rhythm: sharpen, recover, compete." },
    { name: "Championship taper (demo)", from: 7 * 13, to: 7 * 17, color: "rose", focus: "Lower volume, high quality, confidence." },
  ] as const;
  const [trackA] = await db.select().from(tracks).where(eq(tracks.seasonId, season.id)).orderBy(asc(tracks.sortOrder)).limit(1);
  for (const p of phaseDefs) {
    await createPhase(actor, { seasonId: season.id, trackId: trackA.id, name: p.name, startDate: addDays(weekA, p.from), endDate: addDays(weekA, p.to), focus: p.focus, color: p.color }, { isDemo: true });
  }

  const practice = ({ day, title, exercises, more }: DemoPractice) => ({
    kind: "practice",
    date: addDays(weekA, day),
    startTime: "15:30",
    endTime: "18:00",
    title: `DEMO – ${title}`,
    locationId: cms,
    confirmation: "confirmed",
    blocks: exercises.map((key, i) => ({ ...library.get(key)!, id: newBlockId(), start: i })),
    ...more,
  });
  const practices = Object.fromEntries(Object.entries<DemoPractice>(DEMO_PRACTICES).map(([name, p]) => [name, practice(p)]));

  const meetB = {
    kind: "meet",
    date: addDays(weekB, 2),
    startTime: "16:00",
    endTime: "19:00",
    title: "DEMO – Meet at Demo Opponent HS (fictional)",
    confirmation: "confirmed",
    locationId: null,
    locationNote: "Away — Demo Opponent High School (fictional venue)",
    announcement: "Demo: full uniform, body cords, and a water bottle. Bus leaves from the main lot.",
    meet: { opponent: "Demo Opponent HS (fictional)", homeAway: "away", reportTime: "14:30", busDepart: "14:45", busReturn: "19:30", address: "Fictional address — replace with the real venue", details: "Sample away meet showing report time and bus times." },
    blocks: [],
  };
  const satB = {
    kind: "tournament",
    date: addDays(weekB, 5),
    startTime: "08:00",
    endTime: null,
    title: "DEMO – Invitational (fictional, tentative)",
    confirmation: "tentative",
    locationId: null,
    locationNote: "Demo venue (fictional)",
    announcement: "Demo: tentative — details will be confirmed.",
    meet: { opponent: "", homeAway: "neutral", reportTime: "07:30", busDepart: null, busReturn: null, address: "", details: "Individual event; parents provide transportation (demo)." },
    blocks: [],
  };
  const holidayC = {
    kind: "holiday",
    date: addDays(weekC, 3),
    startTime: null,
    endTime: null,
    title: "DEMO – No practice (holiday example)",
    confirmation: "confirmed",
    locationId: null,
    announcement: "Demo: example of a holiday with no practice.",
    blocks: [],
  };
  const homeMeetC = {
    kind: "meet",
    date: addDays(weekC, 1),
    startTime: "16:00",
    endTime: "19:00",
    title: "DEMO – Home meet vs. Second Demo HS (fictional)",
    confirmation: "tentative",
    locationId: gl,
    announcement: "Demo: home meet in the GL Red Gym — arrive by 3:15 for setup.",
    meet: { opponent: "Second Demo HS (fictional)", homeAway: "home", reportTime: "15:15", busDepart: null, busReturn: null, address: "", details: "" },
    blocks: [],
  };

  const created: Record<string, string> = {};
  await db.transaction(async (tx) => {
    const all = { ...practices, meetB, satB, holidayC, homeMeetC };
    for (const [name, doc] of Object.entries(all)) {
      const row = await createEventTx(tx, actor, doc, { trackId: trackA.id, action: "create", summary: "Created (demo)", isDemo: true });
      created[name] = row.id;
    }
    // Demo template
    await createTemplateTx(
      tx,
      actor,
      {
        name: "DEMO – Standard practice",
        description: "Warm-up, footwork, blade work, bouts, injury prevention and a cool-down.",
        doc: { ...practices.mon, privateNotes: "" },
      },
      { externalRef: DEMO_TEMPLATE_KEY, isDemo: true },
    );
  });

  // Publish everything except the Friday draft, then show a cancellation and an unpublished edit.
  const publishIds = Object.entries(created)
    .filter(([name]) => name !== "friDraft")
    .map(([, id]) => id);
  await publish(actor, { trackId: trackA.id, mode: "selected", rowIds: publishIds, note: "Demo season loaded (sample content)." });
  await publishPhases(actor, { trackId: trackA.id });
  await setCanceled(actor, created.canceled, { canceled: true, reason: "Gym unavailable (demo example)", publish: true });
  const edited = await getEvent(created.edited);
  if (edited) await saveEvent(actor, edited.id, { baseVersion: edited.version, doc: { ...edited, title: `${edited.title} (changed, not published yet)` } });
  await audit(db, actor.id, "demo.loaded", { events: Object.keys(created).length });
  return { alreadyLoaded: false, ...(await demoStatus()), weekStart: weekA };
}

