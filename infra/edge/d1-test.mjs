// Local Miniflare database only. No endpoint accepts game traffic.
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

const mf = new Miniflare(convertV4MiniflareOptions({
  host:"127.0.0.1",port:0,workers:[{name:"test",modules:true,compatibilityDate:"2026-01-01",
  script:"export default {fetch(){return new Response(null,{status:404})}}",
  d1Databases:["INBOX"]}],
}));
try {
 const db = await mf.getD1Database("INBOX");
 await db.exec(`CREATE TABLE q(batch TEXT PRIMARY KEY, body TEXT NOT NULL, received INTEGER, available INTEGER, ticket TEXT);
CREATE INDEX ready ON q(available);
CREATE TABLE usage(bytes INTEGER);
INSERT INTO usage VALUES(0);
CREATE TRIGGER added AFTER INSERT ON q BEGIN UPDATE usage SET bytes=bytes+length(CAST(new.body AS BLOB)); END;
CREATE TRIGGER removed AFTER DELETE ON q BEGIN UPDATE usage SET bytes=bytes-length(CAST(old.body AS BLOB)); END;`);
 const meter=[];
 async function execute(label,sql,...args){
    const r=await db.prepare(sql).bind(...args).run();
    meter.push({label,read:r.meta.rows_read,written:r.meta.rows_written});
    return r.results;
 }
 const body=JSON.stringify({batch_id:randomUUID(),payload:"x".repeat(1100)});
 const id=JSON.parse(body).batch_id;
 const admit=(key,bytes)=>execute("admit",`INSERT INTO q SELECT ?,?,0,0,NULL FROM usage
    WHERE bytes+length(CAST(? AS BLOB))<=? ON CONFLICT DO NOTHING RETURNING batch`,key,bytes,bytes,body.length);
 const lease=now=>execute("lease",`UPDATE q SET ticket=?, available=? WHERE batch=(
    SELECT batch FROM q WHERE available<=? AND received>? ORDER BY available LIMIT 1)
    RETURNING batch,body,ticket`,randomUUID(),now+30,now,now-64800);
 const ack=(ticket,now)=>execute("ack","DELETE FROM q WHERE batch=? AND ticket=? AND available>? RETURNING batch",id,ticket,now);

 assert.equal((await admit(id,body)).length,1);
 const [receipt]=await lease(43200);
 assert.equal(receipt.body,body);
 assert.equal((await ack(receipt.ticket,43201)).length,1);
 console.table(meter);
 console.log("Measured normal cycle:",meter.reduce((sum,x)=>sum+x.written,0),"writes,",meter.reduce((sum,x)=>sum+x.read,0),"reads");
 assert.equal((await admit(id,body)).length,1);
 assert.equal((await admit(randomUUID(),body)).length,0);
 const pulls=await Promise.all([lease(43200),lease(43200)]);
 const held=pulls.flat();
 assert.equal(held.length,1);
 const [renewed]=await lease(43230);
 assert.equal((await ack(held[0].ticket,43231)).length,0);
 assert.equal((await ack(renewed.ticket,43231)).length,1);
 assert.equal((await admit(id,body)).length,1);
 assert.equal((await lease(64800)).length,0);
 await db.prepare("DELETE FROM q WHERE received<=?").bind(0).run();
 assert.equal(await db.prepare("SELECT bytes FROM usage").first("bytes"),0);
 console.log("PASS D1 12h offline, concurrent claims, stale ACK rejection, capacity, expiry");
} finally {await mf.dispose()}
