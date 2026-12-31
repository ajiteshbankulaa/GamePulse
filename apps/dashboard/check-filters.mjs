import {chromium} from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:"msedge"});
try {
 const p=await browser.newPage({viewport:{width:1440,height:960}});
 await p.goto("http://127.0.0.1:13100/preview");
 p.setDefaultTimeout(6000);
 await p.locator(".curve").waitFor();
 await p.screenshot({path:"../../.local/filters.png"});
 const rows=p.locator(".review tbody tr");
 assert.equal(await rows.count(),28);
 const before=await p.locator(".detail").innerText();
 await p.getByLabel("First session").selectOption("repeat");
 assert.notEqual(await p.locator(".detail").innerText(),before);
 await p.getByLabel("Return day").selectOption("1");
 await p.getByText("Day 1 retention").waitFor();
 await p.getByLabel("Compare with").selectOption("v16");
 await p.getByRole("button",{name:"Show counts"}).click();
 const start=await rows.first().locator("td").first().innerText();
 await p.getByLabel("Joined from").fill(start);
 assert.equal(await rows.count(),1);
 const dl=p.waitForEvent("download");
 await p.getByText("Export CSV").click();
 assert.equal((await dl).suggestedFilename(),"Retention.csv");
 await p.getByText("Reset",{exact:true}).click();
 assert.equal(await rows.count(),28);
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.locator("body").evaluate(b=>b.scrollWidth),390);
 await p.getByText("City records",{exact:true}).first().click();
 await p.getByLabel("Disaster").fill("Tornado");
 assert.equal(await rows.count(),1);
 console.log("PASS segment, metric, comparison, count mode, date, CSV, reset, mobile and search")
}finally{await browser.close()}
