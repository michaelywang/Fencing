import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/server/auth/sessions";
import { createEvent, getEvent, listRevisions, listTrackEvents, saveEvent } from "@/server/services/events";
import { publish } from "@/server/services/publishing";
import { cancelAndShift, previewShift } from "@/server/services/shift";
import { getPublicEvent } from "@/server/services/public";
import { SECRET, TRACK_A, makeUser, practiceDoc, resetDb } from "./helpers";

// Fixed "today" so the dates below are always in the future.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-01T15:00:00Z"));
});
afterAll(() => vi.useRealTimers());
beforeEach(resetDb);

const plan = (name: string, date: string, extra: Record<string, unknown> = {}) =>
  practiceDoc({
    date,
    title: name,
    theme: `${name} theme`,
    privateNotes: `${SECRET} day note ${date}`,
    coachAssignments: { shared: `Lead ${date}`, foil: "", epee: "", saber: "" },
    blocks: (practiceDoc().blocks as Array<Record<string, unknown>>).map((b) => ({ ...b, title: `${name}: ${b.title}` })),
    ...extra,
  });

async function seed(coach: SessionUser) {
  const p0 = await createEvent(coach, plan("Plan A", "2026-11-09"), { trackId: TRACK_A });
  const p1 = await createEvent(coach, plan("Plan B", "2026-11-10"), { trackId: TRACK_A });
  const p2 = await createEvent(coach, plan("Plan C", "2026-11-11", { anchor: true }), { trackId: TRACK_A });
  const p3 = await createEvent(coach, plan("Plan D", "2026-11-12"), { trackId: TRACK_A });
  const meet = await createEvent(coach, practiceDoc({ date: "2026-11-13", kind: "meet", title: "Dual meet", blocks: [] }), { trackId: TRACK_A });
  const after = await createEvent(coach, plan("Plan E", "2026-11-16"), { trackId: TRACK_A });
  const rows = await listTrackEvents(TRACK_A);
  await publish(coach, { trackId: TRACK_A, mode: "selected", rowIds: rows.map((r) => r.id) });
  return { p0, p1, p2, p3, meet, after };
}

const versions = (p: Awaited<ReturnType<typeof previewShift>>) => Object.fromEntries([p.canceled, ...p.days].map((d) => [d.rowId, d.version]));

describe("cancel and shift plans forward", () => {
  it("previews the practices up to the next competition, keeping anchors in place", async () => {
    const coach = await makeUser();
    const { p0, p1, p2, p3 } = await seed(coach);
    const pv = await previewShift(p0.id, {});
    expect(pv.nextCompetition?.date).toBe("2026-11-13");
    expect(pv.until).toBe("2026-11-12");
    expect(pv.days.map((d) => d.rowId)).toEqual([p1.id, p2.id, p3.id]);
    expect(pv.days.find((d) => d.rowId === p2.id)?.kept).toBe(true);
    expect(pv.chain).toEqual([p0.id, p1.id, p3.id]);
    expect(pv.days[0].plan.title).toBe("Plan B");
    expect(pv.days[0].plan.mix.map((m) => [m.theme.name, m.count])).toEqual([["Warm-up", 1], ["Footwork and distance", 1], ["Blade work", 3], ["Bouting and competition", 3], ["Cool-down", 1]]);
  });

  it("moves plans forward, drops the chosen plan, keeps day details, and publishes in one step", async () => {
    const coach = await makeUser();
    const { p0, p1, p2, p3, after } = await seed(coach);
    const pv = await previewShift(p0.id, {});
    const res = await cancelAndShift(coach, p0.id, { reason: "Snow day", drop: p3.id, expectChain: pv.chain, versions: versions(pv), publish: "all", operationId: crypto.randomUUID() });
    expect(res).toMatchObject({ moved: 2, droppedRowId: p3.id, published: 3, movedTo: "2026-11-10" });

    const [a, b, c, d, e] = await Promise.all([p0, p1, p2, p3, after].map((r) => getEvent(r.id)));
    expect(a!.status).toBe("canceled");
    expect(a!.cancelReason).toBe("Snow day · Plan moved to Tue, Nov 10");
    expect(a!.blocks).toEqual([]);
    expect(b!.title).toBe("Plan A");
    expect(b!.blocks[0].title).toMatch(/^Plan A:/);
    // day details stay with the day
    expect(b!.date).toBe("2026-11-10");
    expect(b!.coachAssignments.shared).toBe("Lead 2026-11-10");
    expect(b!.privateNotes).toContain("day note 2026-11-10");
    expect(c!.title).toBe("Plan C"); // anchor untouched
    expect(d!.title).toBe("Plan B"); // Plan D dropped
    expect(e!.title).toBe("Plan E"); // after the meet: untouched

    // the dropped plan is still in History
    const revs = await listRevisions(p3.id);
    expect(revs.some((r) => /replaced “Plan D”/.test(r.summary))).toBe(true);

    // students see the cancellation and the moved plans, never private notes
    const live0 = await getPublicEvent(p0.logicalId);
    const live1 = await getPublicEvent(p1.logicalId);
    const live3 = await getPublicEvent(p3.logicalId);
    expect(live0?.status).toBe("canceled");
    expect(live0?.blocks).toEqual([]);
    expect(live1?.title).toBe("Plan A");
    expect(live3?.title).toBe("Plan B");
    expect(JSON.stringify([live0, live1, live3])).not.toContain(SECRET);
    // public URLs (logical ids) did not change
    expect(live1?.id).toBe(p1.logicalId);
  });

  it("dropping an earlier plan only moves the plans before it", async () => {
    const coach = await makeUser();
    const { p0, p1, p3 } = await seed(coach);
    const pv = await previewShift(p0.id, {});
    await cancelAndShift(coach, p0.id, { reason: "", drop: p1.id, expectChain: pv.chain, versions: versions(pv), publish: "none" });
    expect((await getEvent(p1.id))!.title).toBe("Plan A");
    expect((await getEvent(p3.id))!.title).toBe("Plan D");
    expect((await getEvent(p0.id))!.cancelReason).toBe("Plan moved to Tue, Nov 10");
    // nothing published
    expect((await getPublicEvent(p0.logicalId))?.status).toBe("scheduled");
    expect((await getPublicEvent(p1.logicalId))?.title).toBe("Plan B");
  });

  it("refuses a stale shift (a following practice changed after the preview) and changes nothing", async () => {
    const coach = await makeUser();
    const { p0, p1, p3 } = await seed(coach);
    const pv = await previewShift(p0.id, {});
    const cur = (await getEvent(p1.id))!;
    await saveEvent(coach, p1.id, { baseVersion: cur.version, doc: { ...plan("Plan B", "2026-11-10"), theme: "edited meanwhile" } });
    const err = await cancelAndShift(coach, p0.id, { reason: "Snow", drop: p3.id, expectChain: pv.chain, versions: versions(pv), publish: "all" }).catch((e) => e);
    expect(err.code).toBe("shift_stale");
    expect((await getEvent(p0.id))!.status).toBe("scheduled");
    expect((await getEvent(p3.id))!.title).toBe("Plan D");
  });

  it("without shifting, only the cancellation is published and the plan stays on the day", async () => {
    const coach = await makeUser();
    const { p0, p1 } = await seed(coach);
    const cur = (await getEvent(p0.id))!;
    await saveEvent(coach, p0.id, { baseVersion: cur.version, doc: { ...plan("Plan A", "2026-11-09"), theme: "UNFINISHED DRAFT EDIT" } });
    const res = await cancelAndShift(coach, p0.id, { reason: "Gym closed", drop: null, publish: "cancel" });
    expect(res).toMatchObject({ moved: 0, published: 1 });
    const live = await getPublicEvent(p0.logicalId);
    expect(live?.status).toBe("canceled");
    expect(live?.cancelReason).toBe("Gym closed");
    expect(live?.blocks.length).toBeGreaterThan(0);
    expect(JSON.stringify(live)).not.toContain("UNFINISHED DRAFT EDIT");
    expect((await getEvent(p1.id))!.title).toBe("Plan B");
  });

  it("never moves a practice that already has a log, and replays a repeated request once", async () => {
    const coach = await makeUser();
    const { p0, p1, p3 } = await seed(coach);
    const cur = (await getEvent(p1.id))!;
    const logged = plan("Plan B", "2026-11-10");
    (logged.blocks as Array<Record<string, unknown>>)[0].done = true;
    await saveEvent(coach, p1.id, { baseVersion: cur.version, doc: logged });
    const pv = await previewShift(p0.id, {});
    expect(pv.days.find((d) => d.rowId === p1.id)).toMatchObject({ logged: true, kept: true });
    expect(pv.chain).toEqual([p0.id, p3.id]);
    const op = crypto.randomUUID();
    const input = { reason: "Snow", drop: p3.id, expectChain: pv.chain, versions: versions(pv), publish: "none" as const, operationId: op };
    const first = await cancelAndShift(coach, p0.id, input);
    const again = await cancelAndShift(coach, p0.id, input);
    expect(first.moved).toBe(1);
    expect(again.replayed).toBe(true);
    expect((await getEvent(p3.id))!.title).toBe("Plan A");
    expect((await getEvent(p1.id))!.title).toBe("Plan B");
  });

  it("only practices can shift, and an already canceled practice is refused", async () => {
    const coach = await makeUser();
    const { p0, meet } = await seed(coach);
    await expect(previewShift(meet.id, {})).rejects.toMatchObject({ status: 400 });
    await cancelAndShift(coach, p0.id, { reason: "", drop: null, publish: "none" });
    await expect(previewShift(p0.id, {})).rejects.toMatchObject({ code: "already_canceled" });
  });
});
