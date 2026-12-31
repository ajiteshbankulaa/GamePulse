import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const project = process.argv[2];
assert.match(project, /^rehearsal_[0-9a-f]{12}$/);
const owner = readFileSync(new URL("../../infra/stage/.env.stage", import.meta.url), "utf8")
  .match(/^STAGE_OWNER=(\w+)$/m)[1];
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
try {
  for (const width of [1360, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", () => errors.push("JS error"));
    await page.route("**/*", route => route.request().url().startsWith("http://127.0.0.1:13100/") ? route.continue() : route.abort());
    // Route the review read to a disposable test project with actual SQL aggregates.
    await page.route("**/control?*", route => {
      const url = new URL(route.request().url());
      if(url.origin !== "http://127.0.0.1:13100") return route.abort();
      if(url.searchParams.get("path")==="/city_live/cohorts")
        url.searchParams.set("path","/"+project+"/cohorts");
      if(url.searchParams.get("path")==="/city_live/settings")
        url.searchParams.set("path","/"+project+"/settings");
      return route.continue({url:url.href});
    });
    await page.goto("http://127.0.0.1:13100/");
    await page.getByLabel("Owner key", {exact:true}).fill(owner);
    await page.getByRole("button", {name:"Open workspace"}).click();
    await page.getByText(/12 returns from 100/).waitFor();
    assert.equal(await page.locator("body").evaluate(b=>b.scrollWidth),width);
    await page.screenshot({path:"../../.local/review"+width+".png",fullPage:true});
    for(const name of ["Time spent","Player paths","City records"]) {
      await page.locator(".review nav").getByText(name).click();
      await page.getByRole("heading",{name,exact:true,level:1}).waitFor();
    }
    await page.getByText("tornado",{exact:true}).waitFor();
    const nav=name=>page.locator(".review nav").getByText(name,{exact:true}).click();
    await nav("Dashboard");
    await page.getByRole("heading",{name:"Active",exact:true}).waitFor();
    await nav("Economy");
    await page.getByText("50,000",{exact:true}).first().waitFor();
    await nav("Frequency");
    await page.getByText("60%",{exact:true}).first().waitFor();
    await nav("Experiments");
    await page.getByText(/Check assignment/).waitFor();
    await nav("Releases");
    await page.getByLabel("Release note",{exact:true}).fill("Changes "+width);
    await page.getByRole("button",{name:"Save note"}).click();
    await page.getByText("Changes "+width,{exact:true}).waitFor();
    await page.getByRole("button",{name:/Event explorer/}).click();
    const projects = page.getByLabel("Current project");
    await projects.waitFor();
    assert.equal(await projects.inputValue(), "city_live");
    await projects.selectOption(project);
    await page.waitForFunction(p=>document.querySelector('[aria-label="Current project"]').value===p,project);
    await page.locator(".eventSelect select").selectOption("mutation_roll:1");
    await page.getByText("clear · 33.33%").waitFor();
    await page.locator(".plot svg").waitFor();
    assert.equal(await page.locator("body").evaluate(b => b.scrollWidth),width);
    await page.getByRole("button",{name:"Funnels"}).click();
    await page.getByText("1 · 50.0%").waitFor();
    assert.deepEqual(errors, []);
    console.log(width, "PASS live default, isolated report, mutation rate, chart and funnel");
    await page.close();
  }
} finally {
  await browser.close();
}
