import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
const server = createServer(async (req, res) => {
  const file = {
    "/": "index.html",
    "/app.css": "app.css",
    "/app.js": "app.js",
  }[req.url];
  if (!file) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader(
    "Content-Type",
    file.endsWith("js")
      ? "text/javascript"
      : file.endsWith("css")
        ? "text/css"
        : "text/html",
  );
  res.end(await readFile("public-demo/" + file));
});
if (!process.env.DEMO_URL)
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base =
  process.env.DEMO_URL || "http://127.0.0.1:" + server.address().port + "/";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || undefined,
});
try {
  await mkdir("../../output/playwright", { recursive: true });
  for (const [name, width, height] of [
    ["explorer", 1380, 950],
    ["explorer-mobile", 390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [],
      network = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => network.push(r.url()));
    page.setDefaultTimeout(10000);
    await page.goto(base, { timeout: 60000 });
    await page.locator(".plot svg").waitFor();
    assert.equal(
      await page.locator("body").evaluate((b) => b.scrollWidth),
      width,
    );
    await page.waitForTimeout(1500);
    console.log(
      "Renderer",
      (await page.locator(".signal canvas").count()) ? "WebGL" : "SVG",
    );
    await page.screenshot({
      path: "../../output/playwright/" + name + ".png",
      fullPage: true,
    });
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const before = await page.locator(".numbers strong").first().textContent();
    await click("+ Generate samples");
    await page.waitForFunction(
      (x) => document.querySelector(".numbers strong")?.textContent !== x,
      before,
    );
    await page
      .getByRole("combobox", { name: "Filter" })
      .selectOption("won:true");
    await page.locator(".numbers strong").first().waitFor();
    const file = page.waitForEvent("download");
    await click("Export CSV");
    assert((await file).suggestedFilename().endsWith(".csv"));
    await click("Schemas");
    await click("+ New event");
    await click("Import JSON");
    await page
      .locator("textarea")
      .fill(await readFile("../../contracts/quest.json", "utf8"));
    await click("Register schema");
    await page.getByText("240", { exact: true }).first().waitFor();
    await click("Funnels");
    await page.locator(".stage").first().waitFor();
    await click("Schemas");
    await click("+ New event");
    await page.getByLabel("Event name").fill("custom_round");
    await click("Register schema");
    await page.locator(".plot svg").waitFor();
    await page.getByRole("button", { name: /Dark/ }).click();
    await page.locator(".night").waitFor();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".signal svg").waitFor();
    assert.equal(await page.locator(".signal canvas").count(), 0);
    assert.deepEqual(errors, []);
    assert(
      network.every((url) =>
        [base, base + "app.js", base + "app.css"].includes(url),
      ),
      network.join(","),
    );
    console.log(name, "PASS", network.length, "static requests");
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
