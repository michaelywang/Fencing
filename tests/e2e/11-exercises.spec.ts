import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { SECRET, adminContext, apiCall, createEvent, exercisePractice, mainTrack, practiceDoc } from "./helpers";

/**
 * Working with exercises: practices from the older format, reusing exercises,
 * the library, the practice log and the import. Dates are in late March 2027,
 * away from the other specs.
 */
test.describe.configure({ mode: "serial" });

interface Saved {
  event: { blocks: Array<{ title: string; duration: number; sets?: string; reps?: string; themeId?: string | null; source?: { drillId: string } | null; objective?: string }> };
}

test("a practice in the older format reads as sets and reps, and can be simplified and put back", async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/admin");
  const doc = practiceDoc("2027-03-22", { title: "Older plan", theme: "" });
  Object.assign(doc.blocks[2], { summary: "Small parry, straight to the target.", objective: "Build a reliable riposte.", steps: ["Partner extends", "Parry and riposte"], reps: "10 per side" });
  const ev = await createEvent(page, doc);
  expect((await apiCall(page, `/api/events/${ev.id}/publish`, { body: {} })).status).toBe(200);

  // Students: exercises by theme. Breaks and equipment, minutes and longer notes are not shown.
  await page.goto(`/e/${ev.logicalId}`);
  const plan = page.getByTestId("practice-plan");
  await expect(plan.getByRole("row", { name: /Parry 4 riposte/ })).toContainText("10 per side");
  await expect(plan.getByText("Water break")).toHaveCount(0);
  await expect(plan.getByText(/40 min|Build a reliable riposte/)).toHaveCount(0);

  // Coaches: opening it changes nothing; "simplify" keeps only the short version, and Undo brings the text back.
  await page.goto(`/coach/e/${ev.id}`);
  await expect(page.getByText("This practice was written in the older, longer format.", { exact: false })).toBeVisible();
  expect((await apiCall<{ event: { version: number } }>(page, `/api/events/${ev.id}`)).data.event.version).toBe(ev.version);
  await page.getByRole("button", { name: "simplify this practice" }).click();
  await expect(page.getByText(/now sets and reps only/)).toBeVisible();
  await expect(page.getByText(/Saved/).first()).toBeVisible({ timeout: 15_000 });
  const blocks = async () => (await apiCall<Saved>(page, `/api/events/${ev.id}`)).data.event.blocks;
  await expect.poll(async () => (await blocks()).some((b) => b.title === "Water break")).toBe(false);
  expect((await blocks()).find((b) => b.title === "Parry 4 riposte")).toMatchObject({ reps: "10 per side" });
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await blocks()).find((b) => b.title === "Parry 4 riposte")?.objective).toBe("Build a reliable riposte.");
  await ctx.close();
});

test("exercises come back: suggested while typing, copied from a practice, and kept in the library", async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/admin");
  const { trackId } = await mainTrack(page);
  const themes = (await apiCall<{ curriculum: { themes: Array<{ id: string; key: string }> } }>(page, "/api/curriculum")).data.curriculum.themes;
  const themeId = (key: string) => themes.find((t) => t.key === key)!.id;
  await createEvent(page, exercisePractice("2027-03-23", [{ title: "Glide and lunge", themeId: themeId("blade-work"), sets: "4", reps: "6", repsNote: "each partner" }, { title: "Pool bouts to 5", themeId: themeId("bouting-competition"), reps: "6 bouts" }], { title: "Source day" }), trackId);
  const ev = await createEvent(page, exercisePractice("2027-03-24", [], { title: "Reuse day" }), trackId);

  await page.goto(`/coach/e/${ev.id}`);
  await page.getByRole("button", { name: "Blade work", exact: true }).click();
  const form = page.getByTestId("exercise-form");
  await page.keyboard.type("glid");
  await page.getByRole("option", { name: /Glide and lunge/ }).click();
  await expect(form.getByLabel("Sets")).toHaveValue("4");
  await expect(form.getByLabel("Reps")).toHaveValue("6");
  await expect(form.getByLabel("What is one rep?")).toHaveValue("each partner");
  await form.getByRole("button", { name: "Save to library" }).click();
  await expect(page.getByText(/is in the exercise library now/)).toBeVisible();
  await form.getByRole("button", { name: "Done" }).click();

  // Copy the bouts from the other day.
  await page.getByRole("button", { name: "Copy from another practice or the library…" }).click();
  const dialog = page.getByRole("dialog", { name: "Add exercises you already have" });
  await dialog.getByLabel("Search").fill("pool");
  await dialog.getByRole("checkbox", { name: /Pool bouts to 5/ }).first().check();
  await dialog.getByRole("button", { name: "Add 1 exercise" }).click();
  await expect(page.getByTestId("theme-section")).toHaveCount(2);
  await expect(page.getByText(/Saved/).first()).toBeVisible({ timeout: 15_000 });
  await expect.poll(async () => (await apiCall<Saved>(page, `/api/events/${ev.id}`)).data.event.blocks.map((b) => [b.title, b.sets ?? "", b.reps ?? "", Boolean(b.source)])).toEqual([
    ["Glide and lunge", "4", "6", true],
    ["Pool bouts to 5", "", "6 bouts", false],
  ]);

  // Changing the library copy leaves the practice alone.
  await page.goto(`/coach/drills?track=${trackId}`);
  const row = page.getByTestId("library-exercise").filter({ hasText: "Glide and lunge" });
  await row.getByRole("button", { name: "Edit Glide and lunge" }).click();
  const edit = page.getByRole("dialog");
  await edit.getByLabel("Sets").fill("9");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(row).toContainText("9 × 6");
  expect((await apiCall<Saved>(page, `/api/events/${ev.id}`)).data.event.blocks[0].sets).toBe("4");
  await row.getByRole("button", { name: "Delete Glide and lunge" }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row).toHaveCount(1);
  await ctx.close();
});

test("the practice log lists every practice and downloads as a spreadsheet, for coaches only", async ({ browser, page: family }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/admin");
  const { trackId } = await mainTrack(page);
  await page.goto(`/coach/log?track=${trackId}&when=all`);
  const entry = page.getByTestId("log-entry").filter({ hasText: "Older plan" });
  await expect(entry).toContainText("Parry 4 riposte");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download spreadsheet" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^gl-fencing-practice-log-.*\.csv$/);
  const csv = fs.readFileSync(await download.path(), "utf8");
  expect(csv).toContain("Glide and lunge");
  expect(csv).toContain("Build a reliable riposte."); // the longer text of older practices is part of the log
  expect(csv).toContain(SECRET);
  expect((await family.request.get(`/api/practice-log?track=${trackId}`)).status()).toBe(401);
  await family.goto("/coach/log");
  await expect(family).toHaveURL(/\/login/);
  await ctx.close();
});

test("the example file imports as drafts, with its themes", async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/admin");
  const { trackId } = await mainTrack(page);
  await page.goto(`/coach/import?track=${trackId}`);
  const file = path.resolve("public/examples/gl-fencing-import-example.json");
  await page.locator('input[type="file"]').first().setInputFiles(file);
  await page.getByRole("button", { name: /Check file/ }).click();
  await expect(page.getByText("Check passed — ready to import.")).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "2. Import" }).click();
  await expect(page.getByText("Imported.", { exact: true })).toBeVisible();
  const source = JSON.parse(fs.readFileSync(file, "utf8")) as { events: Array<{ date: string; exercises?: Array<{ name: string }> }> };
  const planned = source.events.find((e) => e.exercises?.length)!;
  const { events } = (await apiCall<{ events: Array<{ date: string; publication: string; blocks: Array<{ title: string; themeId: string | null }> }> }>(page, `/api/events?from=${planned.date}&to=${planned.date}&track=${trackId}`)).data;
  const mine = events.find((e) => e.blocks.some((b) => b.title === planned.exercises![0].name))!;
  expect(mine.publication).toBe("draft");
  expect(mine.blocks.map((b) => b.title)).toEqual(planned.exercises!.map((x) => x.name));
  expect(mine.blocks.every((b) => b.themeId)).toBe(true);
  await ctx.close();
});
