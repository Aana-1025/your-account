import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import { createApp } from "../server.js";

test("a saved job stays visible through search and reload and can be removed", { timeout: 30_000 }, async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "saved-jobs-browser-"));
  const savedFile = join(directory, "saved-jobs.json");
  const server = createApp({ savedFile });
  let browser;

  t.after(async () => {
    try {
      await browser?.close();
    } finally {
      if (server.listening) await new Promise((resolve) => server.close(resolve));
      await rm(savedFile, { force: true });
      await rmdir(directory);
    }
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ timeout: 10_000 });
  const page = await browser.newPage();
  page.setDefaultTimeout(5_000);

  const [stylesheet, document] = await Promise.all([
    page.waitForResponse(`${origin}/styles.css`),
    page.goto(origin),
  ]);
  assert.ok(document?.ok(), "The job board page should load");
  assert.ok(stylesheet.ok(), "The job board stylesheet should load");
  assert.match(stylesheet.headers()["content-type"], /^text\/css\b/);
  assert.equal(await page.locator(".search-pill").evaluate((element) => getComputedStyle(element).position), "relative");

  const jobs = page.getByRole("region", { name: "Jobs", exact: true });
  const saved = page.getByRole("region", { name: "Saved jobs", exact: true });
  const search = page.getByRole("searchbox", { name: "Search by title, company or place" });
  const firstJob = jobs.getByRole("heading", { name: "Data Analyst Intern", exact: true });
  const save = jobs.getByRole("button", { name: "Save Data Analyst Intern", exact: true });
  const savedButton = jobs.getByRole("button", { name: "Saved Data Analyst Intern", exact: true });
  const remove = saved.getByRole("button", { name: "Remove Data Analyst Intern", exact: true });
  const count = saved.locator("#saved-count");
  const empty = saved.getByText("No saved jobs yet.", { exact: true });

  await empty.waitFor();
  assert.equal(await count.textContent(), "0");
  await save.press("Enter");
  await remove.waitFor();
  assert.equal(await count.textContent(), "1");
  assert.ok(await savedButton.isDisabled());

  await search.fill("Pune");
  await firstJob.waitFor({ state: "detached" });
  assert.deepEqual(await jobs.getByRole("heading", { level: 3 }).allTextContents(), ["Frontend Developer Intern"]);
  assert.ok(await remove.isVisible());
  assert.equal(await count.textContent(), "1");

  await page.reload();
  await remove.waitFor();
  assert.equal(await count.textContent(), "1");

  await page.setViewportSize({ width: 390, height: 720 });
  await page.getByRole("link", { name: "Jump to saved jobs" }).click();
  await remove.press("Enter");
  await empty.waitFor();
  assert.equal(await count.textContent(), "0");
  assert.equal(await page.locator(":focus").getAttribute("id"), "saved-heading");
  await search.fill("");
  await save.waitFor();
  assert.ok(await save.isEnabled());
});
