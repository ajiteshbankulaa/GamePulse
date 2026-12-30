import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const owner = (await readFile("../../.env", "utf8"))
  .match(/^WORKSPACE_OWNER=(.+)$/m)[1]
  .trim();
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || undefined,
});
const slug = "ui_" + randomUUID().replaceAll("-", "");
const url = "http://127.0.0.1:18080/v1/";
const headers = { Authorization: "Bearer " + owner };
let created = false;
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 890 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:3000");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.getByLabel("Owner key").fill(owner);
  await click("Open workspace");
  await click("Projects");
  await page.getByLabel("Project name").fill(slug);
  await click("Create project");
  await page.locator("code").waitFor();
  created = true;
  const token = await page.locator("code").textContent();
  await click("Dismiss");
  await click("+ New event");
  await click("Register schema");
  await page.getByText("No matching events").waitFor();
  const now = new Date().toISOString();
  const response = await fetch(url + "batches", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({
      schema_version: 1,
      batch_id: randomUUID(),
      server_session_id: randomUUID(),
      environment: "test",
      game_build: "v1.0",
      sent_at: now,
      events: [12, 18, 60].map((duration_s) => ({
        name: "quest_completed",
        version: 1,
        properties: { duration_s, difficulty: "easy", bonus: true },
        event_id: randomUUID(),
        session_id: randomUUID(),
        sequence: 1,
        occurred_at: now,
      })),
    }),
  });
  assert.equal(response.status, 202);
  await page.locator(".plot svg").waitFor({ timeout: 90000 });
  assert.equal(
    await page.locator(".numbers strong").first().textContent(),
    "3",
  );
  assert.equal(
    await page.locator(".numbers strong").nth(2).textContent(),
    "30",
  );
  await click("Projects");
  await page.getByText(/0 pending/).waitFor();
  await page.getByLabel("GitHub account ID").fill("123456789");
  await click("Grant read access");
  await page.getByText("GitHub #123456789").waitFor();
  await click("Revoke");
  await page.getByText("GitHub #123456789").waitFor({state:"hidden"});
  await click("Sign out");
  await page.getByLabel("Owner key").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS private dashboard → custom write key → Kafka → chart → sign out",
  );
} finally {
  await browser.close();
  if (created) {
    const r = await fetch(url + "workspace/" + slug, {
      method: "DELETE",
      headers: { ...headers, "X-Confirm-Delete": slug },
    });
    assert.equal(r.status, 200);
  }
}
