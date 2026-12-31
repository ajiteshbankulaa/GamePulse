import assert from "node:assert/strict";
import {forecast, anomalies, difference, wilson} from "./workspace/statistics.ts";

const rows=Array.from({length:28},(_,day)=>[
 {path:"none",day,observed:40,n:100,d7:10,d1:20},
 {path:"repeat",day,observed:40,n:100,d7:70,d1:80}
]).flat();
assert.equal(forecast([]),null);
const fit=forecast(rows);
assert.equal(fit.score.n,1400);
assert.ok(Math.abs(fit.score.base-0.24)<1e-9);
assert.ok(fit.score.model<fit.score.base);
const gap=rows.map(r=>r.day>=14&&r.day<21?{...r,d7:99}:r);
assert.deepEqual(forecast(gap).score,fit.score);
const pending={path:"repeat",day:33,observed:40,n:100,d7:0,d1:0};
const mixed=forecast([...rows,pending,{...pending,path:"unknown",day:0}]);
assert.equal(mixed.groups[2].pending,100);
assert.equal(mixed.groups[2].risk,fit.groups[2].risk);
assert.equal(anomalies(rows).filter(r=>r.flag).length,0);
assert.equal(anomalies([...rows,pending])[0].flag,true);
assert.equal(anomalies([...rows,{...pending,day:39}])[0].day,27);
assert.equal(wilson(0,0),null);
assert.ok(Math.abs(wilson(0,10)[1]-0.27754)<0.0001);
const a={h:40,n:100},b={h:60,n:100};
assert.equal(difference(a,{h:0,n:0}),null);
assert.ok(difference(a,b)[1]>0);
assert.ok(Math.abs(difference(a,b)[2]+difference(b,a)[1])<1e-9);
console.log("PASS maturity, time gap, Brier baseline, outliers, Wilson and Newcombe",fit.score);
