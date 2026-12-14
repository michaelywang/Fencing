import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  nameTokens,
  parseEventDetails,
  parseRescheduled,
  parseScheduleCards,
  parseSelectedSeasonYear,
  scheduleSourceFromUrl,
  teamsFrom,
  to24h,
  toSourceEvent,
} from "@/lib/competitionParse";

const fx = (f: string) => fs.readFileSync(path.resolve("tests/fixtures/digitalsports", f), "utf8");

describe("official schedule parsing (DigitalSports + LeagueMinder fixtures)", () => {
  const html = fx("team-schedule.html");
  const cards = parseScheduleCards(html);

  it("reads every competition card with its Game Info id", () => {
    expect(cards).toHaveLength(17);
    expect(cards[0]).toMatchObject({ eventId: "7658830", schoolId: "2630", stamp: "at", team: "Morris Knolls High School", monthDay: "Dec 9", time: "05:00 PM", rescheduledFrom: "2026-12-09" });
    const home = cards.find((c) => c.eventId === "7754266")!;
    expect(home).toMatchObject({ stamp: "vs", team: "West Morris Mendham High School", location: "Governor Livingston High School - Red Gym" });
    expect(cards.find((c) => c.eventId === "7708450")!.header).toBe("Fantastic Friday");
    expect(parseSelectedSeasonYear(html)).toBe(2026);
  });

  it("reads the event details page including the bus departure time", () => {
    const d = parseEventDetails(fx("details-7730291.html"));
    expect(d.title).toBe("FENCING: Coed V Game");
    expect(d.fields["Date"]).toBe("Tuesday, December 15, 2026");
    expect(d.fields["Transportation Arrangements"]).toContain("Departure Time: 4:15 PM");
    const card = cards.find((c) => c.eventId === "7730291")!;
    const ev = toSourceEvent(card, d, { seasonStartYear: 2026, ourSchool: "Governor Livingston High School", host: "wearegl.digitalsports.com" })!;
    expect(ev).toMatchObject({
      externalId: "ds:7730291",
      date: "2026-12-15",
      startTime: "18:30",
      homeAway: "away",
      opponent: "Montclair High School",
      kind: "meet",
      teams: "both",
      locationName: "George Ennis Annex - Montclair High School",
      address: "100 Chestnut St, Montclair, NJ 07042",
      busDepart: "16:15",
      notes: "George Ennis Annex address: 141 Park St, Montclair",
      canceled: false,
      rescheduledFrom: null,
      url: "https://wearegl.digitalsports.com/file/events/details.php?eid=7730291&sid=2630",
    });
  });

  it("handles tournaments, special titles, home meets without a bus, and boys-only events", () => {
    const opts = { seasonStartYear: 2026, ourSchool: "Governor Livingston High School", host: "wearegl.digitalsports.com" };
    const cetrulo = toSourceEvent(cards.find((c) => c.eventId === "7824349")!, parseEventDetails(fx("details-7824349.html")), opts)!;
    expect(cetrulo).toMatchObject({ date: "2027-01-16", startTime: "08:00", kind: "tournament", eventTitle: "Cetrulo Tournament (Boys)", teams: "boys", opponent: "", busDepart: "06:40", address: "" });
    const mcnair = toSourceEvent(cards.find((c) => c.eventId === "7708450")!, parseEventDetails(fx("details-7708450.html")), opts)!;
    expect(mcnair).toMatchObject({ date: "2027-01-08", homeAway: "home", opponent: "McNair Academy", eventTitle: "Fantastic Friday", kind: "meet", busDepart: null, teams: "both" });
    const mountaineer = toSourceEvent(cards.find((c) => c.eventId === "7732340")!, parseEventDetails(fx("details-7732340.html")), opts)!;
    expect(mountaineer).toMatchObject({ kind: "tournament", teams: "boys", eventTitle: "Mountaineer Fencing Invitational" });
    // without a details page the card still gives a usable event (season year inferred)
    const fallback = toSourceEvent(cards.find((c) => c.eventId === "7613826")!, null, opts)!;
    expect(fallback).toMatchObject({ date: "2027-02-01", startTime: "18:30", homeAway: "home", opponent: "Livingston High School" });
  });

  it("small helpers", () => {
    expect(to24h("6:30 PM EST")).toBe("18:30");
    expect(to24h("12:05 AM")).toBe("00:05");
    expect(to24h("TBA")).toBeNull();
    expect(parseRescheduled("(Rescheduled from 01-18-27)")).toBe("2027-01-18");
    expect(teamsFrom("Santelli Tournament (Girls)")).toBe("girls");
    expect(teamsFrom("Boys and Girls ( V, V ) Game")).toBe("both");
    expect(nameTokens("St. Benedict's Prep School")).toEqual(["benedict"]);
    expect(scheduleSourceFromUrl("https://wearegl.digitalsports.com/team/coed-fencing/?level_id=2&season_id=4&ds_menu=schedule")?.listUrl).toBe(
      "https://wearegl.digitalsports.com/pages/schedule/schedule_ajax.php?level_id=2&season_id=4&team_slug=coed-fencing",
    );
    expect(scheduleSourceFromUrl("https://evil.example.com/team/x/")).toBeNull();
    expect(scheduleSourceFromUrl("http://wearegl.digitalsports.com/team/coed-fencing/")).toBeNull();
  });
});
