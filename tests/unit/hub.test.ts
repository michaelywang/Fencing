import { describe, expect, it } from "vitest";
import { homeUntilDate, isOnHome, isUrgentNow, needsResponse, postInputSchema, summarize, copyMessage, urgentEnd, urgentLocal, type PostTiming } from "@/lib/hub/posts";
import { hubHref, isSitePath } from "@/lib/hub/links";
import { initialsOf, parseRoster, rosterCsv } from "@/lib/hub/roster";
import { resultInputSchema, resultWarnings, seasonRecord, recordText } from "@/lib/hub/results";
import { DIAGRAMS, parseGlossary, sectionHref, sectionInputSchema, stepGroups } from "@/lib/hub/pages";
import { attentionIssues, clockMentions, meetTimes, normalCase, publicTitle } from "@/lib/meets";
import { addDays, todayInTimeZone } from "@/lib/dates";

const NJ = "America/New_York";
const timing = (p: Partial<PostTiming> = {}): PostTiming => ({ homeUntil: "2027-01-20", response: null, outcome: "", urgentUntil: null, ...p });
const ask = { kind: "rsvp" as const, url: "https://example.org/f", respondBy: "2027-01-10" };

describe("post dates", () => {
  it("stays on Home through its end date in New Jersey, not UTC", () => {
    const p = timing({ homeUntil: "2027-01-10" });
    // 11:30 PM on Jan 10 in New Jersey is already Jan 11 in UTC.
    expect(isOnHome(p, todayInTimeZone(NJ, new Date("2027-01-11T04:30:00Z")))).toBe(true);
    expect(isOnHome(p, todayInTimeZone(NJ, new Date("2027-01-11T05:00:00Z")))).toBe(false);
  });
  it("defaults to 14 days, or the linked event's date, and covers an open respond-by date", () => {
    expect(homeUntilDate({ homeUntil: null, publishedOn: "2027-01-01" })).toBe("2027-01-15");
    expect(homeUntilDate({ homeUntil: null, publishedOn: "2027-01-01", eventDate: "2027-01-04" })).toBe("2027-01-04");
    expect(homeUntilDate({ homeUntil: null, publishedOn: "2027-01-05", eventDate: "2027-01-04" })).toBe(addDays("2027-01-05", 14));
    expect(homeUntilDate({ homeUntil: null, publishedOn: "2027-01-01", respondBy: "2027-02-01" })).toBe("2027-02-01");
    expect(homeUntilDate({ homeUntil: "2027-01-02", publishedOn: "2027-01-01", eventDate: "2027-01-09" })).toBe("2027-01-02");
  });
  it("needs a response until the respond-by date has passed or an outcome is added", () => {
    expect(needsResponse(timing({ response: ask }), "2027-01-10")).toBe(true);
    expect(needsResponse(timing({ response: ask }), "2027-01-11")).toBe(false);
    expect(needsResponse(timing({ response: ask, outcome: "Saturday won" }), "2027-01-05")).toBe(false);
  });
  it("ends the urgent banner at the chosen New Jersey time, in winter and in summer", () => {
    const winter = urgentEnd({ date: "2027-01-10", time: "17:00" }, NJ)!;
    expect(winter.toISOString()).toBe("2027-01-10T22:00:00.000Z");
    expect(isUrgentNow({ urgentUntil: winter.toISOString() }, new Date("2027-01-10T21:59:59Z"))).toBe(true);
    expect(isUrgentNow({ urgentUntil: winter.toISOString() }, new Date("2027-01-10T22:00:00Z"))).toBe(false);
    const endOfDay = urgentEnd({ date: "2027-07-10", time: "23:59" }, NJ)!;
    expect(endOfDay.toISOString()).toBe("2027-07-11T04:00:00.000Z");
    expect(urgentLocal(endOfDay.toISOString(), NJ)).toEqual({ date: "2027-07-10", time: "23:59" });
  });
  it("needs only a title, a message and who it is from", () => {
    expect(postInputSchema.parse({ title: "Hi", message: "Text", from: "captains" })).toMatchObject({ section: "news", links: [], response: null, urgentUntil: null });
    expect(postInputSchema.safeParse({ title: " ", message: "Text", from: "captains" }).success).toBe(false);
    expect(postInputSchema.safeParse({ title: "Hi", message: "Text", from: "captains", response: { kind: "rsvp", url: "javascript:alert(1)", respondBy: "2027-01-01" } }).success).toBe(false);
  });
  it("writes a short copy message", () => {
    expect(summarize("**Bring** a dish. We start at 5 p.m. in the gym. More later.")).toBe("Bring a dish. We start at 5 p.m. in the gym.");
    expect(copyMessage({ title: "Potluck", message: "Bring a dish. Thanks. Bye.", response: ask, outcome: "" }, "https://x.test/news/1", "2027-01-01")).toBe("Potluck\n\nBring a dish. Please respond by Sun, Jan 10.\n\nhttps://x.test/news/1");
  });
});

describe("links", () => {
  it("allows pages of this site and web addresses only", () => {
    expect(hubHref("/guide#practice")).toBe("/guide#practice");
    expect(hubHref("https://example.org/a")).toBe("https://example.org/a");
    // Protocol-relative addresses are other sites, never treated as a page of this one.
    expect(hubHref("//other.test")).toBe("https://other.test/");
    expect(isSitePath("//other.test") || isSitePath("/\\other.test")).toBe(false);
    for (const bad of ["javascript:alert(1)", "data:text/html,x", ""]) expect(hubHref(bad), bad).toBeNull();
  });
});

describe("roster upload", () => {
  it("handles blank years, two weapons, extra columns, accents and a repeated name", () => {
    const r = parseRoster(
      [
        "Name,Email,Year,Weapon,Team",
        "Test Fencer One,one@example.org,Sr,épée,Girls",
        "Test Fencer Two,x,,sabre,boys",
        '"Fencer, Testé",x,12,foil/epee,G',
        "TEST  fencer one,x,,Foil,girls",
        "Test Fencer Four,x,Junior,lance,boys",
        "Test Fencer Five,x,13,saber,",
      ].join("\n"),
    );
    expect(r.ignoredColumns).toEqual(["Email"]);
    expect(JSON.stringify(r)).not.toContain("example.org");
    expect(r.rows.map((x) => [x.name, x.year, x.weapons, x.team, x.errors.length])).toEqual([
      ["Test Fencer One", "senior", ["foil", "epee"], "girls", 0],
      ["Test Fencer Two", null, ["saber"], "boys", 0],
      ["Testé Fencer", "senior", ["foil", "epee"], "girls", 0],
      ["Test Fencer Four", "junior", [], "boys", 1],
      ["Test Fencer Five", null, ["saber"], null, 1],
    ]);
    expect(r.rows[0].warnings[0]).toMatch(/combined/);
  });
  it("reads tab-separated paste without a header, and its own CSV download", () => {
    const [a] = parseRoster("Test Fencer One\tFr\tSaber\tboys").rows;
    expect(a).toMatchObject({ year: "freshman", weapons: ["saber"], team: "boys", errors: [] });
    const csv = rosterCsv([{ name: "=Test Fencer", year: null, weapons: ["foil", "saber"], team: "girls" }]);
    expect(csv).toContain("'=Test Fencer");
    expect(parseRoster(csv).rows[0]).toMatchObject({ year: null, weapons: ["foil", "saber"], team: "girls" });
  });
  it("makes initials", () => {
    expect(initialsOf("Test Fencer One")).toBe("TO");
    expect(initialsOf("Élodie")).toBe("É");
  });
});

describe("results", () => {
  const r = (team: "girls" | "boys", gl: number | null, opp: number | null) => ({ team, glScore: gl, oppScore: opp });
  it("adds up season records separately for girls and boys", () => {
    const list = [r("girls", 18, 9), r("girls", 13, 14), r("girls", 14, 13), r("boys", 21, 6), r("boys", 10, 17), r("boys", null, null)];
    expect(recordText(seasonRecord(list, "girls"))).toBe("2–1");
    expect(recordText(seasonRecord(list, "boys"))).toBe("1–1");
  });
  it("warns without blocking when the bouts don't add up", () => {
    const odd = { glScore: 14, oppScore: 12, saber: 5, foil: 5, epee: 5 };
    expect(resultWarnings(odd)).toHaveLength(2);
    expect(resultInputSchema.safeParse(odd).success).toBe(true);
    expect(resultWarnings({ glScore: 18, oppScore: 9, saber: 6, foil: 5, epee: 7 })).toEqual([]);
    expect(resultInputSchema.safeParse({ glScore: 14 }).success).toBe(false);
    expect(resultInputSchema.safeParse({ place: 3, fieldSize: 40 }).success).toBe(true);
  });
});

describe("page sections", () => {
  it("accepts YouTube links only and known drawings only", () => {
    const base = { title: "T" };
    expect(sectionInputSchema.parse({ ...base, videos: [{ title: "V", url: "https://youtu.be/kTw05gC2T9Y" }] }).videos).toEqual([{ title: "V", id: "kTw05gC2T9Y" }]);
    expect(sectionInputSchema.safeParse({ ...base, videos: [{ title: "V", url: "https://evil.test/v" }] }).success).toBe(false);
    expect(sectionInputSchema.safeParse({ ...base, diagrams: ["nope"] }).success).toBe(false);
    expect(sectionInputSchema.parse({ ...base, diagrams: [DIAGRAMS[0]] }).published).toBe(false);
  });
  it("keeps exercises with sets, reps and a video, and asks for a name", () => {
    const parse = (exercises: unknown[]) => sectionInputSchema.safeParse({ title: "T", exercises });
    const ok = parse([{ name: " Heel raise ", sets: "2", reps: "12", repsNote: "each leg", video: "youtu.be/kTw05gC2T9Y" }, { name: "Plank" }]);
    expect(ok.success && ok.data.exercises).toEqual([
      { group: "", name: "Heel raise", description: "", sets: "2", reps: "12", repsNote: "each leg", video: "https://youtu.be/kTw05gC2T9Y" },
      { group: "", name: "Plank", description: "", sets: "", reps: "", repsNote: "", video: "" },
    ]);
    expect(parse([{ name: " ", sets: "2" }]).error?.issues[0]).toMatchObject({ path: ["exercises", 0, "name"], message: "Give each exercise a name" });
    expect(parse([{ name: "X", video: "javascript:alert(1)" }]).success).toBe(false);
  });
  it("puts exercises under their step headings", () => {
    const list = sectionInputSchema.parse({ title: "T", exercises: [{ name: "A" }, { group: "Step 1", name: "B" }, { group: "Step 1 ", name: "C", video: "https://youtu.be/kTw05gC2T9Y" }, { group: "Step 2", name: "D" }] }).exercises;
    const groups = stepGroups(list);
    expect(groups.map((g) => [g.heading, g.rows.map((r) => r.name)])).toEqual([[null, ["A"]], ["Step 1", ["B", "C"]], ["Step 2", ["D"]]]);
    expect(groups[1].rows[1].links).toEqual([{ label: "", url: "https://youtu.be/kTw05gC2T9Y" }]);
  });
  it("knows the public address of each section", () => {
    expect([sectionHref("prevent", "knees"), sectionHref("recover", "concussion"), sectionHref("resources", "videos"), sectionHref("learn", "weapons"), sectionHref("home", "x")]).toEqual(["/injury-care#knees", "/injury-care/recover#concussion", "/resources#videos", "/learn/weapons", "/"]);
  });
  it("reads glossary lines", () => {
    expect(parseGlossary("Intro\n**Parry:** A block.\n- **Halt**: Stop.")).toEqual([{ term: "Halt", meaning: "Stop." }, { term: "Parry", meaning: "A block." }]);
  });
});

describe("meets", () => {
  it("shows official capitals in normal case without touching other titles", () => {
    expect(normalCase("AT MORRIS CATHOLIC")).toBe("At Morris Catholic");
    expect(normalCase("FANTASTIC FRIDAY VS MCNAIR")).toBe("Fantastic Friday vs. McNair");
    expect(normalCase("At GL")).toBe("At GL");
    const meet = { opponent: "Millburn", homeAway: "away" as const, teams: "boys" as const };
    expect(publicTitle({ kind: "meet", title: "AT MILLBURN — BOYS VARSITY DUAL", meet })).toBe("At Millburn");
    expect(publicTitle({ kind: "meet", title: "AT MILLBURN — GIRLS VARSITY DUAL", meet })).toContain("Girls");
  });
  it("leaves bus and return times out for home meets", () => {
    const m = { homeAway: "home" as const, reportTime: "16:00", busDepart: null, busReturn: null };
    expect(meetTimes({ startTime: "17:00", meet: m }).map((t) => t.key)).toEqual(["report", "start"]);
    expect(meetTimes({ startTime: "17:00", meet: { ...m, homeAway: "away" } }).map((t) => [t.key, t.value])).toEqual([["report", "4:00 PM"], ["bus", null], ["start", "5:00 PM"], ["back", null]]);
  });
  it("finds clock times in text, but not dates or scores", () => {
    expect(clockMentions("Bus 16:45, start 6 p.m. on 1/14").map((c) => c.minutes[0])).toEqual([1005, 1080]);
  });
  it("lists what needs attention", () => {
    const ok = { kind: "meet" as const, startTime: "18:00", endTime: null, announcement: "Bus 4:30 PM", location: { name: "Gym", address: "1 Main St" }, locationNote: "", meet: { homeAway: "away" as const, reportTime: "16:15", busDepart: "16:30", busReturn: "21:15", address: "" } };
    expect(attentionIssues(ok)).toEqual([]);
    expect(attentionIssues({ ...ok, kind: "practice" as const, location: null })).toEqual([]);
    const bad = attentionIssues({ ...ok, announcement: "Bus 5:15 PM", location: null, meet: { ...ok.meet, reportTime: null, busReturn: null, busDepart: "19:00" } });
    expect(bad).toHaveLength(4);
    expect(bad.join("\n")).toMatch(/report time or estimated return time[\s\S]*after the start[\s\S]*5:15 PM[\s\S]*No address/);
    expect(attentionIssues({ ...ok, announcement: "", meet: { ...ok.meet, homeAway: "home" as const, busDepart: null, busReturn: null } })).toEqual([]);
  });
});
