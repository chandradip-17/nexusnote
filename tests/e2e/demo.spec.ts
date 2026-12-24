import { expect, test, type Page } from "@playwright/test";

const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on("pageerror", (e) => list.push(e.message));
  page.on("console", (m) => m.type() === "error" && list.push(m.text()));
});
test.afterEach(({ page }) => expect(errors.get(page), "no errors in the browser console").toEqual([]));

const open = async (page: Page, path = "/dashboard") => {
  await page.goto(path);
  await expect(page.getByRole("status", { name: "Loading your workspace" })).toHaveCount(0);
};

test("the guided demo works from start to finish", async ({ page }) => {
  await open(page);
  await expect(page.getByLabel("Knowledge overview").getByRole("link", { name: /14\s*Notes/ })).toBeVisible();
  await page.getByRole("button", { name: "Start the tour" }).click();
  const guide = page.getByRole("region", { name: "Guided tour" });
  await guide.getByRole("button", { name: "Next" }).click();

  await guide.getByRole("button", { name: "Add the brainstorm" }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Brainstorm: self-improving help center");
  await guide.getByRole("button", { name: "Next" }).click();

  await guide.getByRole("button", { name: "Run Fusion on it" }).click();
  const fusion = page.getByRole("dialog", { name: "Knowledge Fusion" });
  await expect(fusion.getByRole("heading", { name: "Summary" })).toBeVisible();
  await expect(fusion.getByText("Simulated AI").first()).toBeVisible();
  await expect(fusion.getByRole("heading", { name: /connected notes?/ })).toBeVisible();
  await expect(fusion.getByRole("heading", { name: "Suggested tasks" })).toBeVisible();
  await expect(fusion.getByRole("heading", { name: "Unanswered questions" })).toBeVisible();
  await fusion.getByRole("button", { name: "Close" }).click();
  await guide.getByRole("button", { name: "Next" }).click();

  await guide.getByRole("button", { name: "Show it in the graph" }).click();
  await expect(page.getByText("New from your latest Fusion run")).toBeVisible();
  await expect(page.getByTestId("graph").getByText("Brainstorm: self-improving help center")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Details" }).getByRole("heading", { name: "Connected notes" })).toBeVisible();
  await guide.getByRole("button", { name: "Next" }).click();

  await guide.getByRole("button", { name: "Ask the question" }).click();
  await expect(page.getByRole("button", { name: /^Source 1/ }).first()).toBeVisible({ timeout: 20_000 });
  await guide.getByRole("button", { name: "Next" }).click();

  await guide.getByRole("button", { name: "Open the board" }).click();
  const todo = page.getByTestId("column-todo").getByRole("listitem");
  await expect(todo.first()).toBeVisible();
  const before = await todo.count();
  await page.getByRole("main").getByRole("button", { name: /^Accept(?! all)/ }).first().click();
  await expect(todo).toHaveCount(before + 1);
  await guide.getByRole("button", { name: "Finish" }).click();
  await expect(guide).toHaveCount(0);
});

test("notes are created, edited, found and kept after a reload", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "New note" }).first().click();
  await page.getByRole("textbox", { name: "Title" }).fill("Orbital mechanics");
  await page.keyboard.press("Enter");
  await page.keyboard.type("## Basics\nA **transfer orbit** needs two burns.");
  await expect(page.locator(".ProseMirror h2")).toHaveText("Basics");
  await expect(page.locator(".ProseMirror strong")).toHaveText("transfer orbit");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/quote");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Quoted line");
  await expect(page.locator(".ProseMirror blockquote")).toContainText("Quoted line");
  // Reloading at once, before autosave has run, must not lose the last words.
  await page.reload();
  await expect(page.locator(".ProseMirror blockquote")).toContainText("Quoted line");

  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Search notes, or type a command").fill("orbital");
  await page.getByRole("option", { name: /Orbital mechanics/ }).first().click();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Orbital mechanics");

  await page.getByRole("button", { name: "Note actions" }).click();
  await page.getByRole("menuitem", { name: "Move to trash" }).click();
  await page.goto("/notes?view=trash");
  await page.getByRole("button", { name: "Restore Orbital mechanics" }).click();
  await page.goto("/notes");
  await expect(page.getByRole("link", { name: "Orbital mechanics" }).first()).toBeVisible();
});

test("a transcript becomes meeting notes with suggested tasks", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Paste or import" }).click();
  await page.getByRole("tab", { name: "Meeting" }).click();
  await page.getByRole("button", { name: "Use a sample transcript" }).click();
  await page.getByRole("button", { name: "Create meeting notes" }).click();
  const dialog = page.getByRole("dialog", { name: "Capture" });
  await expect(dialog.getByText("Simulated AI")).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Decisions" })).toBeVisible();
  await dialog.getByRole("button", { name: "Create note" }).click();
  await expect(page.locator(".ProseMirror")).toContainText("the beta opens with five customers");
});

test("study cards can be made and answered", async ({ page }) => {
  await open(page, "/study");
  await page.getByRole("main").getByRole("button", { name: "New set" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New study set" });
  await dialog.getByText("Vector databases").click();
  await dialog.getByRole("button", { name: "Create set" }).click();
  await page.getByRole("button", { name: /^Study \d+ due/ }).click();
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  const show = page.getByRole("button", { name: /Show answer/ });
  if (await show.isVisible()) {
    await show.click();
    await page.getByRole("button", { name: /Got it/ }).click();
  } else {
    await page.keyboard.press("1");
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await expect(page.getByText(/^2 of \d+$/)).toBeVisible();
});

test("AI rewriting never replaces text without approval", async ({ page }) => {
  await open(page, "/notes/demo-pricing");
  const editor = page.locator(".ProseMirror");
  const before = await editor.innerText();
  const panel = page.getByRole("complementary", { name: "Assistant panel" });
  await panel.getByRole("tab", { name: "Write" }).click();
  await panel.getByRole("button", { name: "Key points" }).click();
  await expect(panel.getByRole("button", { name: "Discard" })).toBeVisible();
  expect(await editor.innerText()).toBe(before);
  await panel.getByRole("button", { name: "Insert" }).click();
  expect((await editor.innerText()).length).toBeGreaterThan(before.length);
});

for (const theme of ["dark", "light"] as const) {
  test(`every screen fits a phone in the ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((t) => localStorage.getItem("nexusnote:ui") ?? localStorage.setItem("nexusnote:ui", JSON.stringify({ state: { theme: t }, version: 0 })), theme);
    for (const path of ["/dashboard", "/notes", "/notes/demo-rag", "/graph", "/assistant", "/tasks", "/tasks?view=board", "/study", "/collections", "/settings", "/login"]) {
      await open(page, path);
      await expect(page.locator("main")).toBeVisible();
      const overflow = await page.evaluate(() => [...document.querySelectorAll("main *")].filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.right <= innerWidth + 1) return false;
        for (let p = el.parentElement; p; p = p.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX) && p.getBoundingClientRect().right <= innerWidth + 1) return p.tagName === "MAIN" || p.tagName === "BODY" || p.tagName === "HTML" || p.matches("main > div > div.overflow-y-auto");
        return true;
      }).slice(0, 3).map((el) => el.outerHTML.slice(0, 160)));
      expect.soft(overflow, `${path} fits the screen`).toEqual([]);
    }
    await open(page);
    expect(await page.locator("html").evaluate((el) => el.classList.contains("light"))).toBe(theme === "light");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("dialog", { name: "Navigation" }).getByRole("link", { name: "Tasks" }).click();
    await expect(page).toHaveURL(/tasks/);
  });
}
