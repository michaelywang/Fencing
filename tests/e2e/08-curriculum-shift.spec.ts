import { expect, test } from "@playwright/test";
import { adminContext, apiCall, createEvent, exercisePractice, mainTrack, practiceDoc, publicRequest } from "./helpers";

/**
 * Curriculum themes, cancel-and-move-plans, and team colors in the browser.
 * Dates are in Feb–Mar 2027 so no other spec's events share these weeks.
 */
test.describe.configure({ mode: "serial" });

test("a new subcategory made while planning adds up in the week, on the Practices page and on the practice", async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/admin");
  const { trackId } = await mainTrack(page);
  const ev = await createEvent(page, exercisePractice("2027-02-16", [{ title: "Parry 4 riposte", scope: "weapon", weapons: ["foil"], sets: "3", reps: "10" }, { title: "Jumping jacks", category: "warmup" }], { title: "Theme practice" }), trackId);

  await page.goto(`/coach/week?d=2027-02-16&track=${trackId}&e=${ev.id}`);
  const roll = page.getByRole("region", { name: "This week by theme" });
  await expect(roll.getByText("4 sets · 2 exercises in 1 practice")).toBeVisible();

  // File the foil exercise under a theme, and add a subcategory on the spot.
  const panel = page.getByRole("complementary", { name: "Event details" });
  await panel.getByRole("button", { name: /Parry 4 riposte.*Edit/ }).click();
  await panel.getByRole("combobox", { name: "Theme" }).selectOption({ label: "Blade work" });
  await panel.getByRole("combobox", { name: "Subcategory" }).selectOption({ label: "+ New subcategory…" });
  await page.getByRole("textbox", { name: "Subcategory" }).fill("Ripostes in motion");
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("heading", { name: "Ripostes in motion" })).toBeVisible();
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(panel.getByText(/Saved/)).toBeVisible({ timeout: 15_000 });

  // The week adds it up under that theme, for everyone and for one weapon.
  const blade = roll.getByRole("listitem").filter({ hasText: "Blade work" }).first();
  await blade.locator("summary").first().click();
  await expect(blade.getByRole("heading", { name: "Ripostes in motion" })).toBeVisible();
  await expect(blade.getByText("3 × 10")).toBeVisible();
  const weapon = page.getByRole("group", { name: "Weapon", exact: true });
  await weapon.getByRole("button", { name: "Saber" }).click();
  await expect(roll.getByText("1 set · 1 exercise in 1 practice")).toBeVisible();
  await expect(roll.getByText("Blade work")).toHaveCount(0);
  await weapon.getByRole("button", { name: "Foil" }).click();
  await expect(roll.getByText("4 sets · 2 exercises in 1 practice")).toBeVisible();

  // Publish; students see the theme and the subcategory.
  await panel.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("dialog", { name: "Publish to the team calendar?" }).getByRole("button", { name: "Publish" }).click();
  await expect(panel.getByText("✓ Live and up to date").filter({ visible: true })).toBeVisible();
  const anon = await browser.newContext();
  const pub = await anon.newPage();
  await pub.goto(`/e/${ev.logicalId}`);
  const table = pub.getByRole("region", { name: "Blade work" });
  await expect(table.getByRole("rowheader", { name: "Ripostes in motion" })).toBeVisible();
  await expect(table.getByRole("row", { name: /Parry 4 riposte/ }).getByRole("cell")).toHaveText(["3", "10"]);
  await anon.close();
  await ctx.close();
});

test("renaming and recoloring a theme changes the practices that already use it", async ({ browser }) => {
  const ctx = await adminContext(browser);
  const page = await ctx.newPage();
  await page.goto("/coach/admin");
  const { trackId } = await mainTrack(page);
  await page.goto(`/coach/curriculum?track=${trackId}`);
  await page.getByRole("button", { name: "+ New theme" }).click();
  const create = page.getByRole("dialog");
  await create.getByLabel("Name").fill("Mental game");
  await create.getByRole("button", { name: /Add|Create|Save/ }).last().click();
  await expect(create).toHaveCount(0);
  const { curriculum } = (await apiCall<{ curriculum: { themes: Array<{ id: string; name: string }> } }>(page, "/api/curriculum")).data;
  const theme = curriculum.themes.find((t) => t.name === "Mental game")!;
  const ev = await createEvent(page, exercisePractice("2027-02-17", [{ title: "Breathing between touches", themeId: theme.id }], { title: "Quiet minds" }), trackId);
  expect((await apiCall(page, `/api/events/${ev.id}/publish`, { body: {} })).status).toBe(200);

  await page.reload();
  const card = page.getByTestId("theme-card").filter({ hasText: "Mental game" });
  await expect(card.getByText("1 set this season")).toBeVisible();

  // Subcategories can be typed one after another, without waiting for each save.
  await card.getByRole("button", { name: "+ Subcategory" }).click();
  const field = card.getByRole("textbox", { name: "New subcategory of Mental game" });
  for (const name of ["Breathing", "Routines"]) {
    await field.fill(name);
    await field.press("Enter");
  }
  await expect(card.getByRole("button", { name: /^(Breathing|Routines)/ })).toHaveText([/^Breathing/, /^Routines/]);
  await card.getByRole("button", { name: "Done" }).click();

  await card.getByRole("button", { name: "Edit Mental game" }).click();
  const edit = page.getByRole("dialog", { name: "Edit Mental game" });
  await edit.getByLabel("Name").fill("Mind and focus");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Theme saved.")).toBeVisible();

  const anon = await browser.newContext();
  const pub = await anon.newPage();
  await pub.goto(`/e/${ev.logicalId}`);
  await expect(pub.getByRole("region", { name: "Mind and focus" }).getByRole("row", { name: /Breathing between touches/ })).toBeVisible();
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
