import { expect, test } from "@playwright/test";
import { adminContext, apiCall, createEvent, mainTrack, practiceDoc, publicRequest } from "./helpers";

/**
 * Curriculum themes, cancel-and-move-plans, and team colors in the browser.
 * Dates are in Feb–Mar 2027 so no other spec's events share these weeks.
 */
test.describe.configure({ mode: "serial" });

test("filing a drill under a theme rolls it into the week tally and shows on the public practice", async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/admin");
  const { trackId } = await mainTrack(page);
  const ev = await createEvent(page, practiceDoc("2027-02-16", { title: "Theme practice" }), trackId);

  await page.goto(`/coach/week?d=2027-02-16&track=${trackId}&e=${ev.id}`);
  const tally = page.getByRole("region", { name: "This week by theme" });
  await expect(tally.getByText(/^0 drills in curriculum themes/)).toBeVisible();

  // File the foil drill under a sample theme and category from the block editor.
  const panel = page.getByRole("complementary", { name: "Event details" });
  await panel.getByRole("button", { name: /Parry 4 riposte/ }).click();
  await panel.getByRole("combobox", { name: "Theme" }).selectOption({ label: "Beats, parries and ripostes" });
  await panel.getByRole("combobox", { name: "Category" }).selectOption({ label: "Parry–riposte" });
  await panel.getByRole("button", { name: "Close editor" }).click();
  await expect(panel.getByText(/Saved/)).toBeVisible({ timeout: 15_000 });

  // The week tally counts it under that theme, for all weapons and for foil only.
  await expect(tally.getByText(/^1 drill in curriculum themes/)).toBeVisible();
  await expect(tally.getByText("Beats, parries and ripostes").first()).toBeVisible();
  await tally.getByRole("group", { name: "Count drills for" }).getByRole("button", { name: "Saber" }).click();
  await expect(tally.getByText(/^0 drills in curriculum themes/)).toBeVisible();
  await tally.getByRole("group", { name: "Count drills for" }).getByRole("button", { name: "Foil" }).click();
  await expect(tally.getByText(/^1 drill in curriculum themes/)).toBeVisible();

  // Publish; students see the theme on the drill card.
  await panel.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("dialog", { name: "Publish to the team calendar?" }).getByRole("button", { name: "Publish" }).click();
  await expect(panel.getByText("✓ Live and up to date")).toBeVisible();
  const anon = await browser.newContext();
  const pub = await anon.newPage();
  await pub.goto(`/e/${ev.logicalId}`);
  await expect(pub.getByText("Beats, parries and ripostes").first()).toBeVisible();
  await expect(pub.getByText("Parry–riposte").first()).toBeVisible();
  await anon.close();
  await ctx.close();
});

test("canceling a practice moves the plans forward, and the coach picks which plan drops", async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/admin");
  const { trackId } = await mainTrack(page);
  const mk = (date: string, title: string) => createEvent(page, practiceDoc(date, { title, theme: title }), trackId);
  const one = await mk("2027-03-01", "Plan one");
  const two = await mk("2027-03-02", "Plan two");
  const three = await mk("2027-03-03", "Plan three");

  await page.goto(`/coach/week?d=2027-03-01&track=${trackId}`);
  await page.getByRole("button", { name: /Cancel the .*Mar 1.* practice/ }).click();
  const dialog = page.getByRole("dialog", { name: /Cancel .*Mar 1.* practice\?/ });
  await dialog.getByLabel("Reason (shown to students)").fill("Snow day — school closed");
  await dialog.getByRole("radio", { name: /Move plans forward/ }).check();

  // Before/after comparison, then choose to drop Tuesday's plan instead of the last one.
  await expect(dialog.getByTestId("shift-comparison")).toBeVisible();
  await dialog.getByTestId("drop-choice").getByRole("radio", { name: /Plan two/ }).check();
  await expect(dialog.getByTestId("dropped-plan")).toContainText("Plan two");
  await page.getByTestId("confirm-cancel-shift").click();
  await expect(dialog).toBeHidden();

  // Monday is canceled (reason visible on the card), Monday's plan now runs Tuesday,
  // Tuesday's plan dropped (kept in History), Wednesday unchanged.
  await expect(page.getByText(/Snow day — school closed/).first()).toBeVisible();
  const rows = (await apiCall<{ events: Array<{ id: string; date: string; status: string; title: string; cancelReason: string; blocks: unknown[] }> }>(page, `/api/events?from=2027-03-01&to=2027-03-03&track=${trackId}`)).data.events;
  const byId = new Map(rows.map((r) => [r.id, r]));
  expect(byId.get(one.id)).toMatchObject({ status: "canceled", title: "" });
  expect(byId.get(one.id)!.cancelReason).toMatch(/Snow day — school closed · Plan moved to .*Mar 2/);
  expect(byId.get(one.id)!.blocks).toHaveLength(0);
  expect(byId.get(two.id)).toMatchObject({ status: "scheduled", title: "Plan one", date: "2027-03-02" });
  expect(byId.get(three.id)).toMatchObject({ status: "scheduled", title: "Plan three", date: "2027-03-03" });

  // The dropped plan is recoverable from Tuesday's history.
  const hist = await apiCall<{ revisions: Array<{ summary: string }> }>(page, `/api/events/${two.id}/revisions`);
  expect(hist.status).toBe(200);
  expect(hist.data.revisions.map((r) => r.summary).join("\n")).toMatch(/replaced “Plan two”/);
  await ctx.close();
});

test("an administrator's team colors apply to the public site without a redeploy", async ({ browser, request }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/admin");
  await expect(page.getByTestId("appearance-settings")).toBeVisible();
  const set = await apiCall(page, "/api/admin/appearance", { method: "PUT", body: { preset: "gl", colors: { foil: "#0f766e" }, selection: "soft" } });
  expect(set.status).toBe(200);
  const home = await publicRequest(request, "/");
  expect(home.status).toBe(200);
  expect(home.text).toContain("--color-foil:#0f766e");
  // Back to the default so other tests see the standard palette.
  expect((await apiCall(page, "/api/admin/appearance", { method: "PUT", body: { preset: "gl" } })).status).toBe(200);
  expect((await publicRequest(request, "/")).text).not.toContain("--color-foil:#0f766e");
  await ctx.close();
});
