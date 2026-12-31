import { useEffect, useState } from "react";
import "./review.css";

type Group = {build:string;day:number;observed:number;path:string;n:number;seconds:number;city:number;lab:number;coins:number;attacks:number} & Partial<Record<`d${number}`,number>>;
type Snapshot = {rows:Group[];records:{kind:string;attacks:number;lots:number;coins:number}[]};
const milestones=[1,3,7,14,30];
const sum=(rows:Group[],fn:(g:Group)=>number)=>rows.reduce((s,r)=>s+fn(r),0);
const num=(n:number)=>n.toLocaleString("en-US",{maximumFractionDigits:1});
const date=(day:number)=>new Date(day*86400000).toISOString().slice(0,10);
function rate(rows:Group[],age:number){
 const ready=rows.filter(g=>g.observed>g.day+age);
 const hits=sum(ready,g=>g[`d${age}`]||0), n=sum(ready,g=>g.n);
 return {hits,n,value:n?100*hits/n:null};
}
function pct(v:number|null){return v===null?"—":num(v)+"%"}
function time(rows:Group[]){
 const done=rows.filter(g=>g.path!=="unknown"),n=sum(done,g=>g.n);
 const avg=(fn:(g:Group)=>number)=>n?sum(done,fn)/n:0;
 return {n,seconds:avg(g=>g.seconds),channels:[avg(g=>g.city),avg(g=>g.lab),avg(g=>g.seconds-g.city-g.lab)]};
}
export function Review({project,api,explore}:{project:string;api:(path:string)=>Promise<Snapshot>;explore:()=>void}){
 const [data,setData]=useState<Snapshot>(),[error,setError]=useState(false);
 const [view,setView]=useState(0),[current,setCurrent]=useState(""),[previous,setPrevious]=useState("");
 const [age,setAge]=useState(7);
 useEffect(()=>{
  let dead=false;
  const load=()=>api("/"+project+"/cohorts").then(d=>{if(!dead){setData(d);setError(false)}}).catch(()=>{if(!dead)setError(true)});
  load();const timer=setInterval(load,15000);
  return ()=>{dead=true;clearInterval(timer)};
 },[project,api]);
 const all=data?.rows||[], builds=[...new Set(all.map(g=>g.build))].sort((a,b)=>Number(b.slice(1))-Number(a.slice(1)));
 const latest=builds.includes(current)?current:builds[0];
 const prior=builds.includes(previous)&&previous!==latest?previous:builds.find(x=>x!==latest);
 const groups=[latest,prior].filter(Boolean).map(key=>all.filter(g=>g.build===key));
 const main=groups[0]||[], base=groups[1]||[], total=sum(main,g=>g.n),metric=rate(main,age),other=rate(base,age);
 const delta=metric.value!==null&&other.value!==null?metric.value-other.value:null;
 const pages=["Return visits","Time spent","Player paths","City records"];
 const options=builds.map(b=><option key={b}>{b}</option>);
 const sessions=groups.map(time);
 const dates=[...new Set(main.map(g=>g.day))];
 const colors=["#265ac7","#18857d","#8795a6"];
 return <div className="review"><div className="reviewInner">
 <header><strong>◩ GamePulse</strong><span>Destroy A City With Disasters</span><small>{project==="city_live"?"Published game":"Test channel"}</small><button onClick={explore}>Event explorer ↗</button></header>
 <div className="reviewHead"><h1>Release review</h1>{latest&&<div><select aria-label="Release" value={latest} onChange={e=>{setCurrent(e.target.value);setPrevious("")}}>{options}</select>
 {prior&&<> vs <select aria-label="Comparison" value={prior} onChange={e=>setPrevious(e.target.value)}>{builds.filter(b=>b!==latest).map(b=><option key={b}>{b}</option>)}</select></>}</div>}</div>
 <p>{view===3?"Recent activity across all builds captured while your desktop was online.":latest?num(total)+" players first observed on "+latest+" · "+dates.length+(dates.length===1?" UTC entry date":" UTC entry dates")+" · Latest observation "+date(Math.max(...main.map(g=>g.observed))):"Waiting for the first published cohort"}</p>
 <nav>{pages.map((name,i)=><button key={name} aria-pressed={view===i} onClick={()=>setView(i)}>{name}</button>)}</nav>
 {error&&<p role="alert">Local report unavailable. Displayed data may be stale. Retrying…</p>}
 <div className="reviewGrid"><article>
 {!data?<h2>Reading local history…</h2>:view===3?<><h2>City leaderboard · 7 days</h2>
 {data.records.length?<table><thead><tr><th>Disaster</th><th>Attacks</th><th>Coins / attack</th><th>Most lots</th></tr></thead>
 <tbody>{data.records.map(d=><tr key={d.kind}><td>{d.kind}</td><td>{d.attacks}</td><td>{num(d.coins/d.attacks)}</td><td>{d.lots}</td></tr>)}</tbody></table>:<p>No city attacks captured yet.</p>}</>:!latest?<><h2>Start with one published session</h2><p>Join a new server running the updated scripts. Leave the desktop collector open while you play. First visits will appear here before return rates mature.</p><p>Studio dry runs stay separate. Check the collector window for authentication errors.</p></>:view===0?<><h2>How many players came back?</h2>
 <p>Exact UTC day after first observation. Select a day to inspect its denominator.</p>
 <div className="comparisonKey"><span>● {latest}</span>{prior&&<span>● {prior}</span>}</div>
 <div className="returnChart">{milestones.map(d=><button aria-pressed={age===d} key={d} onClick={()=>setAge(d)}>
 <span>{pct(rate(main,d).value)}</span><i>{groups.map((g,j)=>{const v=rate(g,d).value;return <b key={j} title={g[0].build+" "+pct(v)} style={{background:j?"#a9b6c9":colors[0],height:(v??0)+"%"}}/>})}</i>D{d}</button>)}</div>
 <table><thead><tr><th>First build</th>{milestones.map(d=><th key={d}>D{d}</th>)}</tr></thead><tbody>{groups.map(g=><tr key={g[0].build}><td>{g[0].build}</td>{milestones.map(d=><td key={d}>{pct(rate(g,d).value)}</td>)}</tr>)}</tbody></table>
 <details><summary>Daily cohorts · D{age}</summary>{dates.map(d=>{const r=rate(main.filter(g=>g.day===d),age);return <p key={d}>{date(d)} · {r.n?r.hits+" / "+r.n+" returned":"Window open"}</p>})}</details></>:view===1?<><h2>Where did the first session go?</h2><p>Estimated seconds per completed session. The full bar represents the mean session length.</p>
 {sessions.map((s,i)=><div className="timeBlock" key={i}><strong>{groups[i][0].build} · {s.n?num(s.seconds)+"s":"No completed sessions"}</strong>
 <div>{s.channels.map((sec,j)=><i key={j} style={{background:colors[j],width:100*sec/Math.max(1,...sessions.map(t=>t.seconds))+"%"}}/>)}</div>
 {["City","Lab","Unclassified"].map((name,j)=><span key={j}><b style={{color:colors[j]}}>● </b>{name} {num(s.channels[j])}s　</span>)}</div>)}</>:<><h2>Who returned on day {age}?</h2><p>Grouped by city attacks in the first recorded session.</p>
 <select aria-label="Return day" value={age} onChange={e=>setAge(+e.target.value)}>{milestones.map(d=><option key={d} value={d}>Day {d}</option>)}</select>
 <table><thead><tr><th>Attacks</th><th>Players</th><th>Returns / eligible</th><th>Rate</th></tr></thead><tbody>{["none","one","repeat","unknown"].map((k,i)=>{const g=main.filter(x=>x.path===k),r=rate(g,age);return <tr key={k}><td>{["None","One","Two or more","No exit recorded"][i]}</td><td>{sum(g,x=>x.n)}</td><td>{r.hits} / {r.n}</td><td>{pct(r.value)}</td></tr>})}</tbody></table></>}
 </article><aside>
 <h2>{view===3?"Biggest haul":!latest?"While your PC sleeps":view===1?"Coverage":view===2?"A question to test":"Day "+age+" · "+latest}</h2>
 {view===3?<p>{num((data?.records||[]).reduce((s,d)=>s+Number(d.coins),0))} recorded coins. Practice hits are excluded. Missing desktop time creates gaps.</p>:!latest?<p>Roblox keeps daily return counts. A running game server can send those totals back when you reconnect.</p>:view===1?<p>{sessions[0].n} of {total} first sessions have exits. Each core placement or attack anchors up to 15 seconds, ending sooner on the next action. Unclassified time may include other gameplay.</p>:view===2?<p>Do players who attack twice come back more often? Compare the groups, then test a faster route to the second attack. Motivation may explain the difference.</p>:<>
 <strong>{pct(metric.value)}</strong><p>{metric.hits} returns from {metric.n} eligible players. {total-metric.n} still lack a closed window.</p>
 <p>{delta===null?"Comparison needs two mature releases.":(delta>0?"+":"")+num(delta)+" percentage points vs "+prior+" ("+other.hits+"/"+other.n+")."} {metric.n<30||other.n<30?"Limited sample.":""}</p></>}
 <svg aria-hidden="true" viewBox="0 0 260 120" style={{marginTop:"auto",width:"100%"}}>
 {Array.from([38,55,30,65,48,78,40,98,58,47,74,35,56],(h,i)=><g key={i} transform={"translate("+i*20+" "+(116-h)+")"}>
 <path d={"M0 0L8 -5L18 0V"+h+"H0Z"} fill="#294967"/><rect width="8" height={h} fill="#385e7b"/>
 {Array.from({length:Math.floor(h/10)},(_,j)=><rect key={j} x="3" y={j*10+4} width="3" height="4" fill={(j+i)%4?"#7797aa":"#ffd490"}/>)}</g>)}
 <path d="M55 5H84L67 26H80L42 58L57 31H44Z" fill="#94e6d4"/></svg>
 <button onClick={()=>setView((view+1)%4)}>{pages[(view+1)%4]} ›</button>
 </aside></div><p>First observed after tracking began, including existing players. Returns can occur on any later build. Differences alone do not establish the effect of an update.</p>
 </div></div>
}
