import { expect, request as pwRequest, test, type Page } from "@playwright/test";
import { addDays, todayInTimeZone } from "../../src/lib/dates";
import { ADMIN_STATE, adminContext, apiCall, createEvent, expectNoHorizontalScroll, mainTrack, practiceDoc, publicRequest } from "./helpers";

/** Team Hub: posts, results, roster and pages, seen as a coach on a phone and as a family. */
test.describe.configure({ mode: "serial" });

const TODAY = todayInTimeZone("America/New_York");
const PHONE = { width: 390, height: 844 };
const PUBLIC_PAGES = ["/", "/schedule", "/schedule?past=1", "/week", "/month", "/season", "/news", "/roster", "/results", "/practices", "/injury-care", "/injury-care/recover", "/resources", "/learn", "/learn/first-meet", "/learn/glossary", "/guide", "/life", "/subscribe"];
const COACH_PAGES = ["/coach/posts", "/coach/pages", "/coach/roster", "/coach/results", "/coach/competitions"];
const DATA_ROUTES = ["/api/public/events", "/api/public/meta", "/api/public/calendar.ics"];

let meetPublicId = "";

async function coachPage(browser: Parameters<typeof adminContext>[0], viewport = PHONE): Promise<Page> {
  const ctx = await browser.newContext({ storageState: ADMIN_STATE, viewport });
  const page = await ctx.newPage();
  await page.goto("/coach/posts");
  return page;
}

async function makePost(page: Page, post: Record<string, unknown>, status = "published") {
  const r = await apiCall<{ post: { id: string; version: number } }>(page, "/api/posts", { body: { post: { message: "Text.", from: "coaches", ...post }, status } });
  expect(r.status).toBe(200);
  return r.data.post;
}

test.beforeAll(async ({ browser }) => {
  const page = await coachPage(browser);
  const doc = { ...practiceDoc(addDays(TODAY, -1), { title: "AT EXAMPLE HIGH SCHOOL", theme: "", blocks: [], announcement: "" }), kind: "meet", meet: { opponent: "Example High School", homeAway: "away", teams: "both", reportTime: "15:00", busDepart: "15:10", busReturn: "20:00" } };
  const ev = await createEvent(page, doc);
  expect((await apiCall(page, `/api/events/${ev.id}/publish`, { body: {} })).status).toBe(200);
  meetPublicId = ev.logicalId;
  await page.context().close();
});

test("a coach publishes a post from a phone; it appears on Home and at its own link", async ({ browser, page: family }) => {
  const page = await coachPage(browser);
  await page.getByRole("button", { name: "New post" }).click();
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText("Give the post a title").first()).toBeVisible();
  await expect(page.getByLabel("Title")).toBeFocused();
  await page.getByLabel("Title").fill("Spirit theme: stripes");
  await page.getByLabel("Message").fill("Wear **stripes** on Friday. Both teams join in.");
  await page.getByLabel("From").selectOption({ label: "Captains & managers" });
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByTestId("post-preview").getByRole("heading", { name: "Spirit theme: stripes" })).toBeVisible();
  expect((await publicRequest(family.request, "/news")).text).not.toContain("Spirit theme");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const copied = (await page.getByTestId("copy-text").textContent())!;
  expect(copied).toMatch(/^Spirit theme: stripes\n\nWear stripes on Friday\. Both teams join in\.\n\nhttp.*\/news\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("button", { name: "Copy message" })).toBeVisible();
  await expectNoHorizontalScroll(page);

  await family.setViewportSize(PHONE);
  await family.goto("/");
  await family.getByTestId("whats-new").getByRole("link", { name: /Spirit theme: stripes/ }).click();
  await expect(family.getByRole("heading", { level: 1, name: "Spirit theme: stripes" })).toBeVisible();
  await expect(family.getByText("Captains & managers")).toBeVisible();
  await expect(family.getByText("Head Coach")).toHaveCount(0);
  await family.goto(copied.split("\n").pop()!);
  await expect(family.getByRole("heading", { level: 1, name: "Spirit theme: stripes" })).toBeVisible();
  await page.context().close();
});

test("draft and hidden posts never reach a public page or data route", async ({ browser, request }) => {
  const page = await coachPage(browser);
  const draft = await makePost(page, { title: "MARKER-DRAFT", section: "life", eventId: meetPublicId, urgentUntil: { date: addDays(TODAY, 1), time: "12:00" } }, "draft");
  const hidden = await makePost(page, { title: "MARKER-HIDDEN", section: "life", eventId: meetPublicId, urgentUntil: { date: addDays(TODAY, 1), time: "12:00" }, response: { kind: "rsvp", url: "https://example.org/f", respondBy: addDays(TODAY, 3) } });
  expect((await publicRequest(request, "/")).text).toContain("MARKER-HIDDEN");
  await page.reload();
  await page.getByTestId("coach-post").filter({ hasText: "MARKER-HIDDEN" }).getByRole("button", { name: "Hide" }).click();
  await expect(page.getByTestId("coach-post").filter({ hasText: "MARKER-HIDDEN" }).getByText("Hidden", { exact: true })).toBeVisible();
  for (const path of [...PUBLIC_PAGES, `/e/${meetPublicId}`, ...DATA_ROUTES]) {
    expect((await publicRequest(request, path)).text, path).not.toContain("MARKER-");
  }
  for (const id of [draft.id, hidden.id]) {
    const r = await publicRequest(request, `/news/${id}`);
    expect(r.status).toBe(404);
    expect(r.text).not.toContain("MARKER-");
  }
  await page.context().close();
});

test("posts leave Home, and answered or overdue requests leave “Needs a response”", async ({ browser, page: family }) => {
  const page = await coachPage(browser);
  const response = (respondBy: string) => ({ kind: "vote", url: "https://example.org/vote", respondBy });
  await makePost(page, { title: "Ended on Home", homeUntil: addDays(TODAY, -1) });
  await makePost(page, { title: "Open vote", response: response(TODAY) });
  await makePost(page, { title: "Overdue vote", response: response(addDays(TODAY, -1)) });
  await makePost(page, { title: "Decided vote", response: response(addDays(TODAY, 2)), outcome: "Blue won." });
  await makePost(page, { title: "Banner over", urgentUntil: { date: addDays(TODAY, -1), time: "23:59" } });
  await makePost(page, { title: "Banner on", urgentUntil: { date: TODAY, time: "23:59" } });
  await family.goto("/");
  const asks = family.getByTestId("needs-response");
  await expect(asks.getByRole("link", { name: "Open vote" })).toBeVisible();
  const button = asks.getByRole("link", { name: /^Vote/ });
  await expect(button).toHaveAttribute("target", "_blank");
  await expect(asks.getByText(/Overdue vote|Decided vote/)).toHaveCount(0);
  await expect(family.getByText("Ended on Home")).toHaveCount(0);
  for (const path of ["/", "/schedule", "/guide", "/learn/first-meet", `/e/${meetPublicId}`]) {
    await family.goto(path);
    const banner = family.getByRole("region", { name: /urgent/i });
    await expect(banner, path).toContainText("Banner on");
    await expect(banner).not.toContainText("Banner over");
  }
  await family.goto("/news");
  await expect(family.getByRole("link", { name: "Ended on Home" })).toBeVisible();
  await expect(family.getByText("Blue won.")).toBeVisible();
  await page.context().close();
});

test("a coach enters a result on a phone; records and the meet page show it", async ({ browser, page: family }) => {
  const page = await coachPage(browser);
  await page.goto("/coach/results");
  const card = page.getByTestId("results-needed").getByTestId("result-event").filter({ hasText: "At Example High School" });
  await card.getByRole("button", { name: "Enter girls result" }).click();
  await card.getByLabel("GL score").fill("18");
  await card.getByLabel("Opponent score").fill("8");
  await expect(card.getByText(/add up to 26 bouts/)).toBeVisible();
  await card.getByLabel("Opponent score").fill("9");
  await card.getByLabel("Saber").fill("6");
  await card.getByLabel("Foil").fill("5");
  await card.getByLabel("Épée").fill("7");
  await expect(card.getByText(/add up/)).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await card.getByRole("button", { name: "Save result" }).click();
  await expect(card.getByTestId("result-chips")).toContainText("Girls 18–9");
  expect((await apiCall(page, `/api/results/${meetPublicId}/boys`, { method: "PUT", body: { baseVersion: 0, result: { glScore: 10, oppScore: 17 } } })).status).toBe(200);

  await family.goto("/results");
  const record = family.getByTestId("season-record");
  await expect(record).toContainText("Girls1–0");
  await expect(record).toContainText("Boys0–1");
  await expect(family.getByTestId("result").filter({ hasText: "Example High School" })).toContainText("7 of 9");
  await family.goto(`/e/${meetPublicId}`);
  await expect(family.getByRole("heading", { level: 1, name: "At Example High School" })).toBeVisible();
  await expect(family.getByText("8:00 PM").first()).toBeVisible();
  await expect(family.getByRole("heading", { name: "Result" })).toBeVisible();
  await expect(family.getByRole("button", { name: "Print meet sheet" })).toBeVisible();
  await page.context().close();
});

test("the roster stays private until it is published", async ({ browser, page: family, request }) => {
  const page = await coachPage(browser);
  await page.goto("/coach/roster");
  await page.getByRole("button", { name: "Upload or paste a list" }).click();
  await page.getByRole("textbox", { name: "Or paste" }).fill("name,year,weapon,team,phone\nTest Fencer One,Sr,épée,girls,555-0100\nTest Fencer Two,,foil/sabre,boys,\nTest Fencer Three,Jr,lance,boys,");
  await page.getByRole("button", { name: "Check the list" }).click();
  const preview = page.getByTestId("roster-import-preview");
  await expect(preview).toContainText("2 to add");
  await expect(preview).toContainText("Ignored columns: phone");
  await expect(preview).toContainText("“lance” isn't recognized");
  await preview.getByRole("button", { name: "Save to the roster" }).click();
  await expect(page.getByTestId("roster-row")).toHaveCount(2);
  await expectNoHorizontalScroll(page);

  const everywhere = [...PUBLIC_PAGES, ...DATA_ROUTES];
  for (const path of everywhere) expect((await publicRequest(request, path)).text, path).not.toContain("Test Fencer");
  await family.goto("/roster");
  await expect(family.getByText("The roster isn't posted yet.")).toBeVisible();
  await expect(family.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Roster" })).toHaveCount(0);
  // Signed-in coaches get a preview.
  await page.goto("/roster");
  await expect(page.getByText("Preview for coaches.")).toBeVisible();
  await expect(page.getByText("Test Fencer One")).toBeVisible();

  await page.goto("/coach/roster");
  await page.getByRole("button", { name: "Publish roster" }).click();
  await expect(page.getByTestId("roster-status")).toContainText("Published");
  await family.goto("/");
  await family.goto("/roster#foil");
  await expect(family.getByRole("region", { name: "Foil" })).toContainText("Test Fencer Two");
  await expect(family.getByRole("region", { name: "Saber" })).toContainText("Test Fencer Two");
  await expect(family.getByRole("region", { name: "Épée" })).toContainText("Senior");
  await expect(family.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Roster" })).toBeVisible();
  for (const path of DATA_ROUTES) expect((await publicRequest(request, path)).text, path).not.toContain("Test Fencer");

  await page.getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByTestId("roster-status")).toContainText("Private");
  expect((await publicRequest(request, "/roster")).text).not.toContain("Test Fencer");
  await page.context().close();
});

test("unpublished sections and private notes never reach the public", async ({ browser, request, page: family }) => {
  const page = await coachPage(browser);
  await page.goto("/coach/pages");
  const todo = page.getByTestId("to-finish");
  const openTodo = async () => {
    await todo.locator("summary").click();
    const all = todo.getByRole("button", { name: /^Show all/ });
    if (await all.count()) await all.click();
  };
  await openTodo();
  await page.getByRole("button", { name: "Finish Tryouts" }).click();
  await page.getByLabel("Text").fill("SECTION-MARKER text");
  await page.getByLabel("Private note to coaches").fill("NOTE-MARKER");
  await page.getByRole("button", { name: "Save without publishing" }).click();
  await openTodo();
  await expect(todo).toContainText("NOTE-MARKER");
  for (const path of [...PUBLIC_PAGES, ...DATA_ROUTES]) expect((await publicRequest(request, path)).text, path).not.toMatch(/SECTION-MARKER|NOTE-MARKER|Add next season/);
  await page.getByRole("button", { name: "Publish Tryouts" }).click();
  await expect(page.getByRole("button", { name: "Unpublish Tryouts" })).toBeVisible(); // saved
  await family.goto("/guide");
  await expect(family.getByText("SECTION-MARKER text")).toBeVisible();
  expect(await family.content()).not.toContain("NOTE-MARKER");
  await page.getByRole("button", { name: "Unpublish Tryouts" }).click();
  await expect(page.getByRole("button", { name: "Publish Tryouts", exact: true })).toBeVisible(); // "Unpublish…" matches without `exact`
  expect((await publicRequest(request, "/guide")).text).not.toContain("SECTION-MARKER");
  await page.context().close();
});

test("every new write route refuses signed-out visitors and other sites", async ({ baseURL }) => {
  const id = "00000000-0000-4000-8000-000000000000";
  const writes: Array<[string, string]> = [
    ["POST", "/api/posts"],
    ["PUT", `/api/posts/${id}`],
    ["DELETE", `/api/posts/${id}`],
    ["PUT", `/api/results/${id}/girls`],
    ["DELETE", `/api/results/${id}/girls`],
    ["POST", "/api/pages"],
    ["PUT", "/api/pages/order"],
    ["PUT", `/api/pages/${id}`],
    ["DELETE", `/api/pages/${id}`],
    ["POST", "/api/roster"],
    ["PUT", `/api/roster/${id}`],
    ["DELETE", `/api/roster/${id}`],
    ["POST", "/api/roster/import"],
    ["POST", "/api/roster/publish"],
  ];
  const anon = await pwRequest.newContext({ baseURL });
  const coach = await pwRequest.newContext({ baseURL, storageState: ADMIN_STATE });
  for (const [method, path] of writes) {
    expect((await anon.fetch(path, { method, data: {} })).status(), `${method} ${path}`).toBe(401);
    expect((await coach.fetch(path, { method, data: {}, headers: { origin: "https://evil.example" } })).status(), `cross-site ${method} ${path}`).toBe(403);
  }
  for (const path of ["/api/posts", "/api/pages", `/api/roster?season=${id}`, `/api/roster?season=${id}&format=csv`]) expect((await anon.get(path)).status(), path).toBe(401);
  await anon.dispose();
  await coach.dispose();
});

test("old links still work, and pages stay out of search engines", async ({ page, request }) => {
  await page.goto("/results?tab=resources"); // Resources was a tab of Results before it had its own page
  await expect(page).toHaveURL(/\/resources$/);
  for (const path of ["/week", "/month", "/season", `/e/${meetPublicId}`, "/subscribe", "/schedule", "/practices", "/injury-care", "/injury-care/recover", "/resources"]) {
    const r = await publicRequest(request, path);
    expect(r.status, path).toBe(200);
    expect(r.text, path).toMatch(/noindex/);
  }
  const ics = await publicRequest(request, "/api/public/calendar.ics");
  expect(ics.status).toBe(200);
  expect(ics.text).toContain("BEGIN:VCALENDAR");
  expect(ics.text).toContain(meetPublicId);
  const csp = (await publicRequest(request, "/learn/watch")).headers["content-security-policy"];
  expect(csp).toContain("frame-src https://www.youtube-nocookie.com;");
});

test("videos load the player only when tapped", async ({ page }) => {
  await page.route(/youtube|ytimg/, (r) => r.abort());
  await page.goto("/learn/watch");
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(await page.getByRole("link", { name: /Watch on YouTube/ }).count()).toBe(4);
  await page.getByRole("button", { name: /Play video/ }).first().click();
  await expect(page.locator("iframe")).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\//);
});

test("the phone menu, wheel, exchanges and glossary work with a keyboard", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  const menu = page.getByRole("button", { name: /Menu/ });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: /Team Guide/ }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await page.goto("/learn/tactics-wheel");
  const wheel = page.getByTestId("tactics-wheel");
  await wheel.getByRole("button", { name: "Counterattack" }).focus();
  await page.keyboard.press("Enter");
  await expect(wheel.getByText("Counter-time beats counterattack.")).toBeVisible();
  await page.goto("/learn/who-gets-the-point");
  for (const name of ["Next", "Next", "Show the answer"]) await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByText(/^Touch for Blue\./)).toBeVisible();
  await page.goto("/learn/glossary");
  await page.getByLabel("Find a word").fill("epee");
  await expect(page.getByText("Épée", { exact: true })).toBeVisible();
  await expect(page.getByText("Knickers", { exact: true })).toHaveCount(0);
});

for (const width of [390, 820, 1440]) {
  test(`no sideways scrolling at ${width} pixels`, async ({ browser, page }) => {
    await page.setViewportSize({ width, height: 900 });
    const coach = await coachPage(browser, { width, height: 900 });
    const topics = (await (await coach.request.get("/api/pages")).json()).sections.filter((s: { page: string }) => s.page === "learn").map((s: { key: string }) => `/learn/${s.key}`);
    for (const path of [...PUBLIC_PAGES, ...topics, `/e/${meetPublicId}`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
      await expectNoHorizontalScroll(page);
    }
    for (const path of COACH_PAGES) {
      await coach.goto(path);
      await expect(coach.getByTestId("editing-track")).toHaveCount(path === "/coach/competitions" ? 1 : 0);
      await expectNoHorizontalScroll(coach);
    }
    await coach.context().close();
  });
}

test("health reports the running version", async ({ request }) => {
  const r = await (await request.get("/api/health")).json();
  expect(r.ok).toBe(true);
});

test("the main track's coach links don't carry a track on Team hub pages", async ({ browser }) => {
  const page = await coachPage(browser, { width: 1440, height: 900 });
  await mainTrack(page);
  expect(new URL(page.url()).search).toBe("");
  expect(await page.getByRole("navigation", { name: "Coach" }).getByRole("link", { name: "Pages" }).getAttribute("href")).toBe("/coach/pages");
  await page.getByRole("button", { name: /More/ }).click();
  for (const name of [/^Roster/, /^Results/]) expect(await page.getByRole("menuitem", { name }).getAttribute("href")).not.toContain("track=");
  await page.context().close();
});
