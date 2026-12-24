import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test.use({
  permissions: ["microphone"],
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
});

test("a PDF becomes a note with its pages, summary and search", async ({ page, context }) => {
  const maker = await context.newPage();
  await maker.setContent("<h1>Tidal power survey</h1><p>Tidal turbines produce predictable electricity in narrow channels. The survey measured nine channels over two years.</p><p style='break-before:page'>Maintenance is the largest cost of tidal turbines. Divers inspect each turbine twice a year.</p>");
  const buffer = await maker.pdf();
  await maker.close();

  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Upload PDF" }).click();
  const dialog = page.getByRole("dialog", { name: "Capture" });
  await dialog.locator("input[type=file]").setInputFiles({ name: "tidal-power.pdf", mimeType: "application/pdf", buffer });
  await expect(dialog.getByText("Page 1 of 2")).toBeVisible();
  await expect(dialog.getByRole("region", { name: "Summary" }).getByText("Simulated AI")).toBeVisible();
  await dialog.getByRole("button", { name: "Create note" }).click();
  await expect(page.locator(".ProseMirror")).toContainText("Divers inspect each turbine twice a year");
  await expect(page.getByText("tidal-power.pdf").first()).toBeVisible();

  await page.goto("/assistant");
  await page.getByRole("textbox", { name: "Your question" }).fill("What is the largest cost of tidal turbines?");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /^Source 1/ }).first().click();
  await expect(page.getByRole("main")).toContainText("Maintenance is the largest cost of tidal turbines");
});

test("a file that only claims to be a PDF is refused", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Upload PDF" }).click();
  const dialog = page.getByRole("dialog", { name: "Capture" });
  await dialog.locator("input[type=file]").setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("hello") });
  await expect(dialog.getByRole("alert")).toContainText("isn't a PDF");
});

test("a voice note can be recorded, played back and typed up", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByRole("timer")).toHaveText("0:01");
  await page.getByRole("button", { name: "Stop recording" }).click();
  await expect(page.getByText("Recording finished")).toBeVisible();
  await expect(page.getByLabel("Your recording")).toBeVisible();
  await page.getByLabel("Transcript").fill("Call the lighthouse keeper about the lamp.");
  await page.getByRole("button", { name: "Create note" }).click();
  await expect(page.locator(".ProseMirror")).toContainText("lighthouse keeper");
});

test("the assistant says when the notes hold no answer", async ({ page }) => {
  await page.goto("/assistant");
  await page.getByRole("textbox", { name: "Your question" }).fill("Which volcano erupted in Iceland?");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toContainText("I couldn't find anything about that in your notes");
  await expect(page.getByRole("button", { name: /^Source \d/ })).toHaveCount(0);
});

test("a note exports as Markdown, and the demo can be reset", async ({ page }) => {
  await page.goto("/notes/demo-pricing");
  await page.getByRole("button", { name: "Note actions" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "Export as Markdown" }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.md$/);
  expect(readFileSync(await download.path(), "utf8")).toMatch(/^# Pricing strategy/);

  await page.getByRole("button", { name: "Note actions" }).click();
  await page.getByRole("menuitem", { name: "Move to trash" }).click();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Reset demo data" }).click();
  await page.getByRole("button", { name: "Reset demo", exact: true }).click();
  await page.goto("/notes");
  await expect(page.getByRole("main").getByRole("link", { name: "Pricing strategy" }).first()).toBeVisible();
});
