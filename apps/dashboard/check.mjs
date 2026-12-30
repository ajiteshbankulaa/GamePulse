import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
await mkdir("../../output/playwright", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || undefined,
});
try {
  for (const [name, width, height] of [
    ["desktop", 1360, 950],
    ["mobile", 390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://127.0.0.1:3000/demo");
    await page.locator(".chart svg").waitFor({ timeout: 90000 });
    await page.getByText("760", { exact: true }).first().waitFor();
    assert.equal(
      await page.locator("body").evaluate((b) => b.scrollWidth),
      width,
    );
    await page.screenshot({
      path: "../../output/playwright/" + name + ".png",
      fullPage: true,
    });
    await page.getByRole("button", { name: /Dark/ }).click();
    await page.locator(".dark").waitFor();
    await page.getByLabel("Time range").selectOption("6");
    await page
      .locator("article b")
      .first()
      .filter({ hasNotText: "760" })
      .waitFor();
    await page.locator("summary").click();
    assert(await page.locator("details table").isVisible());
    assert.deepEqual(errors, []);
    console.log(name, "PASS");
    await page.close();
  }
} finally {
  await browser.close();
}
