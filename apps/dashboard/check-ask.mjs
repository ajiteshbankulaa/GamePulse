import assert from "node:assert/strict";
import {chromium} from "playwright";
const browser=await chromium.launch({channel:"msedge"});
try{
 for(const width of [1360,390]){
  const p=await browser.newPage({viewport:{width,height:900}});
  p.setDefaultTimeout(150000);
  await p.goto("http://127.0.0.1:13100/preview");
  const click=name=>p.getByRole("button",{name,exact:true}).click();
  await click("Model checks");
  await click("Run backtest");
  await p.getByText("Walk forward evaluation").waitFor();
  await p.getByLabel("Economy trend").selectOption("spent");
  assert.equal(await p.locator("body").evaluate(b=>b.scrollWidth),width);
  await p.screenshot({path:"../../.local/checks"+width+".png"});
  await click("Ask GamePulse");
  await p.getByLabel("Question",{exact:true}).fill("What is D7 retention for v18?");
  await click("Ask");
  await p.getByText("Vector and keyword search").waitFor();
  await p.getByText(/690 of 5300/).last().waitFor();
  assert.equal(await p.locator("body").evaluate(b=>b.scrollWidth),width);
  await p.screenshot({path:"../../.local/ask"+width+".png"});
  console.log("PASS local evidence and backtest",width);
  await p.close();
 }
}finally{await browser.close()}
