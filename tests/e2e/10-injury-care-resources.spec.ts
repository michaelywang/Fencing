import { expect, test, type Browser, type Page } from "@playwright/test";
import { ADMIN_STATE, apiCall, expectNoHorizontalScroll, mainTrack } from "./helpers";

/** Injury Care and Resources: what families see, and what a coach changes from a phone. */
test.describe.configure({ mode: "serial" });

const PHONE = { width: 390, height: 844 };

async function coachPage(browser: Browser, path: string): Promise<Page> {
  const ctx = await browser.newContext({ storageState: ADMIN_STATE, viewport: PHONE });
  const page = await ctx.newPage();
  await page.goto(path);
  return page;
}
const choosePage = (page: Page, name: string) => page.getByRole("group", { name: "Choose a page" }).getByRole("button", { name, exact: true }).click();

test("Prevent: every spot on the drawing opens its exercises, with sets and reps", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/injury-care");
  await expect(page.getByTestId("care-note")).toContainText("not medical advice");
  await expect(page.getByTestId("care-note")).toContainText("school athletic trainer");
  const map = page.getByRole("navigation", { name: "Pick a spot" });
  const spots = await map.getByRole("listitem").allTextContents();
  expect(spots.length).toBeGreaterThanOrEqual(6);
  for (const spot of spots) {
    const name = spot.replace(/^(\d+|\+)/, "");
    await map.getByRole("link", { name, exact: true }).click();
    const area = page.getByRole("region", { name, exact: true });
    await expect(area).toBeInViewport();
    await expect(area.getByRole("columnheader", { name: "Sets" })).toBeVisible();
    expect(await area.getByTestId("exercise").count(), name).toBeGreaterThan(1);
  }
  await expectNoHorizontalScroll(page);
});

test("Recover: help comes first, and a plan opens from the drawing, a tap or a link somebody sent", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/injury-care");
  await page.getByRole("link", { name: /Get help first/ }).click();
  await expect(page).toHaveURL(/\/injury-care\/recover#get-help$/);
  await expect(page.getByTestId("care-note")).toBeVisible();
  const help = page.getByRole("region", { name: "Get help first" });
  await expect(help).toBeInViewport();
  await expect(help).toContainText("911");

  const plans = page.getByTestId("care-plan");
  expect(await plans.count()).toBeGreaterThanOrEqual(7);
  await expect(page.locator("details[open]")).toHaveCount(0);
  const ankle = page.locator("#ankle-sprain");
  await page.getByRole("navigation", { name: "What hurts?" }).getByRole("link", { name: "Ankle sprain", exact: true }).click();
  await expect(ankle.getByRole("rowheader", { name: /^Step 1/ })).toBeVisible();
  // Closed by hand, then picked again: the address doesn't change, the plan still opens.
  await ankle.locator("summary").click();
  await expect(ankle.getByRole("rowheader", { name: /^Step 1/ })).toBeHidden();
  await page.getByRole("navigation", { name: "What hurts?" }).getByRole("link", { name: "Ankle sprain", exact: true }).click();
  await expect(ankle.getByRole("rowheader", { name: /^Step 1/ })).toBeVisible();
  await expectNoHorizontalScroll(page);

  await page.goto("about:blank");
  await page.goto("/injury-care/recover#concussion");
  await expect(page.locator("#concussion")).toHaveAttribute("open", "");
  await expect(page.locator("#concussion")).toContainText(/written/i); // New Jersey: written clearance before playing again
});

test("a coach adds a prevention exercise on a phone; families see it and it is offered while planning", async ({ browser, page: family }) => {
  const page = await coachPage(browser, "/coach/pages");
  await choosePage(page, "Injury prevention");
  await page.getByRole("button", { name: "Edit Knees" }).click();
  await page.getByRole("button", { name: "+ Add an exercise" }).click();
  await page.getByRole("button", { name: "Save changes" }).click(); // a row without anything in it is simply dropped …
  await expect(page.getByText(/It's on the public site/)).toBeVisible();
  await page.getByRole("button", { name: "Edit Knees" }).click();
  await page.getByRole("button", { name: "+ Add an exercise" }).click();
  await page.getByLabel("Sets").fill("3");
  await page.getByRole("button", { name: "Save changes" }).click(); // … one without a name is pointed out
  await expect(page.getByText("Check the marked fields", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Exercise", { exact: true })).toBeFocused();
  await page.getByLabel("Exercise", { exact: true }).fill("Spanish squat");
  await page.getByLabel("Reps").fill("30 sec");
  await page.getByLabel("What is one rep?").fill("hold, then rest one minute");
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/It's on the public site/)).toBeVisible();

  await family.goto("/injury-care#knees");
  const row = family.getByRole("region", { name: "Knees" }).getByRole("row", { name: /Spanish squat/ });
  await expect(row.getByRole("cell").first()).toHaveText("3");
  await expect(row).toContainText("hold, then rest one minute");

  const { trackId } = await mainTrack(page);
  const known = await apiCall<{ prevention: Array<{ title: string; exercises: Array<{ name: string; categoryId: string | null }> }> }>(page, `/api/exercises?track=${trackId}&date=2027-03-10`);
  const mine = known.data.prevention.find((a) => a.title === "Knees")!.exercises.find((e) => e.name === "Spanish squat")!;
  expect(mine.categoryId).toBeTruthy();
  await page.context().close();
});

test("the Google Classroom link is saved once and changes Home and Resources", async ({ browser, page: family }) => {
  await family.goto("/resources");
  await expect(family.getByRole("region", { name: "Google Classroom" }).getByRole("link", { name: /Open Google Classroom/ })).toHaveAttribute("href", "https://classroom.google.com/");
  const page = await coachPage(browser, "/coach/pages");
  const box = page.getByTestId("classroom-link");
  await box.getByLabel("Google Classroom").fill("our class");
  await box.getByRole("button", { name: "Save link" }).click();
  await expect(box.getByRole("alert")).toContainText("full web address");
  await box.getByLabel("Google Classroom").fill("https://classroom.google.com/c/example123");
  await expect(box.getByRole("alert")).toHaveCount(0);
  await box.getByRole("button", { name: "Save link" }).click();
  await expect(page.getByText("The Google Classroom button now opens this address.")).toBeVisible();
  for (const path of ["/", "/resources"]) {
    await family.goto(path);
    const link = family.getByRole("main").getByRole("link", { name: /Google Classroom/ }).first();
    await expect(link, path).toHaveAttribute("href", "https://classroom.google.com/c/example123");
    await expect(link).toHaveAttribute("target", "_blank");
  }
  await page.context().close();
});

test("quick add: a YouTube video and a link go on the page in one step, and Undo takes them off", async ({ browser, page: family }) => {
  await family.route(/youtube|ytimg/, (r) => r.abort());
  const page = await coachPage(browser, "/coach/pages");
  const box = page.getByTestId("quick-add");
  const url = box.getByLabel("Add a link or a YouTube video");

  // A video goes with the videos, first in line. The same one twice is refused.
  await url.fill("https://youtu.be/dQw4w9WgXcQ");
  await expect(box.getByText(/YouTube video/).last()).toBeVisible();
  await box.getByLabel("Title").fill("Footwork basics");
  await box.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText(/Added to “Videos”/)).toBeVisible();
  await family.goto("/resources");
  await expect(family.getByRole("button", { name: /^Play video/ }).first()).toHaveAccessibleName("Play video: Footwork basics");
  await url.fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  await box.getByLabel("Title").fill("Again");
  await box.getByRole("button", { name: "Add" }).click();
  await expect(box.getByRole("alert")).toContainText("already has this video");

  // A link in a new group.
  await url.fill("example.org/rules");
  await box.getByLabel("Title").fill("Rule book");
  await box.getByLabel("Put it under").selectOption({ label: "A new group…" });
  await box.getByLabel("Name of the group").fill("Reading");
  await box.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText(/Added to “Reading”/)).toBeVisible();
  // Another one in that group, then undone.
  await url.fill("https://example.org/strategy");
  await box.getByLabel("Title").fill("Strategy notes");
  await box.getByLabel("Put it under").selectOption({ label: "Reading" });
  await box.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Added to “Reading”. It's on the public site.").last()).toBeVisible();
  await family.reload();
  const reading = family.getByRole("region", { name: "Reading" });
  await expect(reading.getByRole("link", { name: /Rule book/ })).toHaveAttribute("href", "https://example.org/rules");
  await expect(reading.getByRole("link", { name: /Strategy notes/ })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).last().click();
  await expect(page.getByText("“Strategy notes” is off the page again.")).toBeVisible();
  await family.reload();
  await expect(reading.getByRole("link", { name: /Rule book/ })).toBeVisible();
  await expect(reading.getByRole("link", { name: /Strategy notes/ })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await page.context().close();
});
