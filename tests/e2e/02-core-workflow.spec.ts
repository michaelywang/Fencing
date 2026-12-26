import { expect, test } from "@playwright/test";
import { SECRET, adminContext, apiCall, mainTrack } from "./helpers";

test.describe.configure({ mode: "serial" });

let eventId = "";
/** Public links use the event's LOGICAL id (stable across tracks), not the working-copy id. */
let publicId = "";

test("a coach writes a practice in themes, sets and reps, mostly from the keyboard, and publishes it", async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/calendar?m=2026-12");
  await page.getByRole("button", { name: "+ New event" }).click();
  const dialog = page.getByRole("dialog", { name: "New event" });
  await dialog.getByLabel("Date").fill("2026-12-08");
  await dialog.getByRole("button", { name: "Practice", exact: true }).click();

  // Side panel opens on the new draft, the month stays in the URL.
  await expect(page).toHaveURL(/m=2026-12/);
  await expect(page).toHaveURL(/e=[0-9a-f-]{36}/);
  eventId = new URL(page.url()).searchParams.get("e")!;
  publicId = (await apiCall<{ event: { logicalId: string } }>(page, `/api/events/${eventId}`)).data.event.logicalId;
  const panel = page.getByRole("complementary", { name: "Event details" });
  await expect(panel.getByText("Draft — only coaches can see this.")).toBeVisible();
  await panel.getByLabel("Focus").fill("Original theme");

  // A theme opens its first exercise with the cursor in the name. Enter goes on to the sets, the reps and the next exercise.
  await panel.getByRole("button", { name: "Footwork and distance", exact: true }).click();
  const form = panel.getByTestId("exercise-form");
  const name = form.getByRole("combobox", { name: "Exercise" });
  await expect(name).toBeFocused();
  for (const text of ["Advance lunge", "3", "10"]) {
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
  }
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("");
  await page.keyboard.type("Partner mirror");
  await form.getByLabel("Sets").fill("2");
  await form.getByLabel("Reps").fill("4");
  await form.getByLabel("What is one rep?").fill("1 rep = one width of the gym, once for each partner");
  await form.getByLabel("Short description").fill("One leads, one keeps the distance.");
  await form.getByRole("combobox", { name: "Subcategory" }).selectOption({ label: "Rhythm and tempo changes" });
  await form.getByRole("button", { name: "Done" }).click();

  // Foil only, with a note for coaches. A second theme gets its own section.
  await panel.getByRole("button", { name: "Blade work", exact: true }).click();
  await page.keyboard.type("Parry 4 riposte");
  await form.getByRole("group", { name: "Who does it" }).getByRole("button", { name: "Foil" }).click();
  await form.getByRole("button", { name: "+ Note for coaches" }).click();
  await form.getByLabel("Note for coaches").fill(`${SECRET} exercise note`);
  await page.keyboard.press("Escape");
  await expect(form).toHaveCount(0);
  await expect(panel.getByTestId("theme-section")).toHaveCount(2);
  await expect(panel.getByText("3 exercises")).toBeVisible();

  // Details and a private note.
  await panel.getByRole("tab", { name: "Details" }).click();
  await panel.getByLabel(/Announcement/).fill("Meet at the Gold Gym doors.");
  await panel.getByRole("tab", { name: "Private notes" }).click();
  await panel.getByLabel(/coaching notes/).fill(`${SECRET} — lineup idea`);
  await expect(panel.getByText(/Saved/)).toBeVisible({ timeout: 15_000 });

  // Publish.
  await panel.getByRole("button", { name: "Publish", exact: true }).click();
  const pub = page.getByRole("dialog", { name: "Publish to the team calendar?" });
  await pub.getByLabel(/Change note/).fill("December practice posted");
  await pub.getByRole("button", { name: "Publish" }).click();
  await expect(panel.getByText("✓ Live and up to date").filter({ visible: true })).toBeVisible();

  // Closing the panel returns to the same month view.
  await panel.getByRole("button", { name: "Close panel" }).click();
  await expect(page).toHaveURL(/m=2026-12/);
  await expect(page).not.toHaveURL(/e=/);
  await ctx.close();
});

test("students read it without an account and never see private notes", async ({ browser }) => {
  const anon = await browser.newContext();
  const page = await anon.newPage();
  await page.goto(`/e/${publicId}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Original theme");
  await expect(page.getByText("Meet at the Gold Gym doors.")).toBeVisible();
  await expect(page.getByText("December practice posted")).toBeVisible(); // public change note
  await expect(page.getByRole("img", { name: "Themes: Footwork and distance, 2 exercises; Blade work, 1 exercise" })).toBeVisible();

  // Theme, subcategory, exercise, sets and reps, with the footnote saying what a rep is.
  const footwork = page.getByRole("region", { name: "Footwork and distance" });
  await expect(footwork.getByRole("row", { name: /Advance lunge/ }).getByRole("cell")).toHaveText(["3", "10"]);
  await expect(footwork.getByRole("rowheader", { name: "Rhythm and tempo changes" })).toBeVisible();
  const mirror = footwork.getByRole("row", { name: /Partner mirror/ });
  await expect(mirror).toContainText("One leads, one keeps the distance.");
  await expect(mirror.getByText("1 rep = one width of the gym, once for each partner").filter({ visible: true })).toHaveCount(1);
  const blade = page.getByRole("region", { name: "Blade work" });
  await expect(blade.getByRole("row", { name: /Parry 4 riposte/ })).toContainText("Foil");
  expect(await page.content()).not.toContain(SECRET);

  // One weapon: the foil exercise and its theme are gone for a saber fencer.
  await page.getByRole("group", { name: "My weapon" }).getByRole("button", { name: "Saber" }).click();
  await expect(blade).toHaveCount(0);
  await expect(mirror).toBeVisible();

  await page.goto("/month?m=2026-12");
  await expect(page.getByRole("link", { name: /Original theme/ }).first()).toBeVisible();
  await anon.close();
});

test("edit as draft keeps the public version; publishing updates the same public URL", async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto(`/coach/e/${eventId}`);
  await page.getByLabel("Focus").fill("Revised theme");
  await expect(page.getByText("Editing as a draft.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Saved/)).toBeVisible({ timeout: 15_000 });

  const anon = await browser.newContext();
  const student = await anon.newPage();
  await student.goto(`/e/${publicId}`);
  await expect(student.getByRole("heading", { level: 1 })).toHaveText("Original theme");

  await page.getByRole("button", { name: "Save & publish changes" }).click();
  await page.getByRole("dialog", { name: "Publish your changes?" }).getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("✓ Live and up to date").filter({ visible: true })).toBeVisible();

  await student.reload();
  await expect(student.getByRole("heading", { level: 1 })).toHaveText("Revised theme");
  await anon.close();
  await ctx.close();
});

test("drafts are invisible publicly, and a preview shows exactly what students will see", async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/calendar?m=2026-12");
  const { trackId } = await mainTrack(page);
  const created = await page.evaluate(async (trackId) => {
    const res = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trackId, doc: { kind: "practice", date: "2026-12-09", startTime: "15:30", title: "Secret draft practice", privateNotes: "hidden" } }),
    });
    return (await res.json()).event as { id: string; logicalId: string };
  }, trackId);
  const anon = await browser.newContext();
  const student = await anon.newPage();
  const res = await student.goto(`/e/${created.logicalId}`);
  expect(res?.status()).toBe(404);
  await student.goto("/month?m=2026-12");
  await expect(student.getByText("Secret draft practice")).toHaveCount(0);

  await page.goto(`/coach/preview/${created.id}`);
  await expect(page.getByText("Preview of this track — exactly what students will see after publishing it.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Secret draft practice");
  expect(await page.content()).not.toContain("hidden</");
  await anon.close();
  await ctx.close();
});
