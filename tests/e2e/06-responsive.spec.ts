import { expect, test, type Page } from "@playwright/test";
import { adminContext, apiCall, expectNoHorizontalScroll } from "./helpers";

/**
 * Responsive checks with the demo season loaded: phone, iPad (portrait and
 * landscape) and desktop. Verifies real interactions, not just screenshots.
 */
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  "ipad-portrait": { viewport: { width: 834, height: 1194 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  "ipad-landscape": { viewport: { width: 1194, height: 834 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
} as const;

interface FeedEvent {
  id: string;
  date: string;
  kind: string;
  status: string;
  title: string;
  blocks: Array<{ title: string; weapons: string[] }>;
}

/** The next demo practice with exercises for one weapon (or the last one, late in the demo). */
async function practiceWithPlan(page: Page): Promise<FeedEvent> {
  const { events } = (await (await page.request.get("/api/public/events")).json()) as { events: FeedEvent[] };
  const today = new Date().toISOString().slice(0, 10);
  const plans = events.filter((e) => e.kind === "practice" && e.status !== "canceled" && e.title.startsWith("DEMO") && e.blocks.some((x) => x.weapons.length));
  return plans.find((e) => e.date >= today) ?? plans[plans.length - 1];
}

const shot = (page: Page, name: string) => page.screenshot({ path: `tests/e2e/.artifacts/screens/${name}.png`, fullPage: true });

test.beforeAll(async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/admin");
  const r = await apiCall(page, "/api/admin/demo", { body: { action: "load" } });
  expect(r.status).toBe(200);
  await ctx.close();
});

for (const [name, device] of Object.entries(SIZES)) {
  test.describe(`${name}`, () => {
    test.use(device);

    test("Home shows what is next in its colors, and a practice remembers the fencer's weapon", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { name: /Next up/ })).toBeVisible();
      await expect(page.getByText(/DEMO – /).first()).toBeVisible();
      await expect(page.getByTestId("practice-plan")).toHaveCount(0);
      await expectNoHorizontalScroll(page);
      await shot(page, `${name}-public-home`);

      const practice = await practiceWithPlan(page);
      await page.goto(`/e/${practice.id}`);
      const plan = page.getByTestId("practice-plan");
      await expect(plan.getByTestId("exercise")).toHaveCount(practice.blocks.length);
      const mine = page.getByRole("group", { name: "My weapon" });
      await mine.getByRole("button", { name: "Épée" }).click();
      const epee = practice.blocks.filter((x) => !x.weapons.length || x.weapons.includes("epee"));
      expect(epee.length).toBeLessThan(practice.blocks.length);
      await expect(plan.getByTestId("exercise")).toHaveCount(epee.length);
      // Remembered on this device.
      await page.reload();
      await expect(mine.getByRole("button", { name: "Épée" })).toHaveAttribute("aria-pressed", "true");
      await expect(plan.getByTestId("exercise")).toHaveCount(epee.length);
      await expectNoHorizontalScroll(page);
    });

    test("month, week, practices and practice pages show themes without horizontal scrolling", async ({ page }) => {
      const practice = await practiceWithPlan(page);
      for (const [path, label] of [
        ["/month", "month"],
        [`/week?d=${practice.date}`, "week"],
        ["/practices", "practices"],
        ["/season", "season"],
      ]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
        await expect(page.getByTestId("theme-bar").filter({ visible: true }).first(), path).toBeVisible();
        await expectNoHorizontalScroll(page);
        await shot(page, `${name}-public-${label}`);
      }

      // Everything on a practice is readable without opening anything, and the color key jumps to a theme.
      await page.goto(`/e/${practice.id}`);
      const plan = page.getByTestId("practice-plan");
      for (const x of practice.blocks) await expect(plan.getByRole("rowheader").filter({ hasText: x.title }).first()).toBeVisible();
      const last = plan.getByRole("list", { name: "Themes" }).getByRole("link").last();
      const theme = (await last.textContent())!.replace(/\d+ exercises?$/, "").trim();
      await last.click();
      await expect(page.getByRole("region", { name: theme })).toBeInViewport();
      await expectNoHorizontalScroll(page);
      await shot(page, `${name}-public-practice`);
    });

    test("coach calendar opens events without losing the month", async ({ browser }) => {
      const ctx = await browser.newContext({ ...device, storageState: "tests/e2e/.artifacts/admin-state.json" });
      const page = await ctx.newPage();
      await page.goto("/coach/admin");
      const demo = (await apiCall<{ workspaces: Array<{ isDemo: boolean; tracks: Array<{ id: string }> }> }>(page, "/api/tracks")).data.workspaces.find((w) => w.isDemo)!;
      await page.goto(`/coach/calendar?track=${demo.tracks[0].id}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByTestId("editing-track")).toContainText("Editing Track A");
      const month = await page.getByRole("heading", { level: 1 }).textContent();
      // Phones show a selected-day list (defaulting to the next day with events); larger screens show the grid.
      const card = page.getByRole("button", { name: /Open details/ }).filter({ visible: true }).first();
      await card.click();
      const panel = page.getByRole("complementary", { name: "Event details" });
      await expect(panel).toBeVisible();
      await expect(panel.getByRole("tab", { name: /Exercises|Details/ }).first()).toBeVisible();
      await shot(page, `${name}-coach-panel`);
      await panel.getByRole("button", { name: "Close panel" }).click();
      await expect(panel).toBeHidden();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(month!);
      await expectNoHorizontalScroll(page);

      await page.goto(`/coach/week?track=${demo.tracks[0].id}`);
      await expectNoHorizontalScroll(page);
      await shot(page, `${name}-coach-week`);
      await ctx.close();
    });
  });
}
