import { useEffect, useState } from "react";
import "./review.css";

import { Workbench, interval } from "./Workbench";
export type Group = {
  arm?: string;
  tracked?: number;
  joins?: number;
  rejoined?: number;
  capped?: number;
  measured?: number;
  earned?: number;
  spent?: number;
  upgrades?: number;
  buyers?: number;
  build: string;
  day: number;
  observed: number;
  path: string;
  n: number;
  seconds: number;
  city: number;
  lab: number;
  coins: number;
  attacks: number;
} & Partial<Record<`d${number}`, number>>;
type Snapshot = {
  rows: Group[];
  records: { kind: string; attacks: number; lots: number; coins: number }[];
};
const milestones = [1, 3, 7, 14, 30];
const sum = (rows: Group[], fn: (g: Group) => number) =>
  rows.reduce((s, r) => s + fn(r), 0);
const num = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 1 });
const date = (day: number) =>
  new Date(day * 86400000).toISOString().slice(0, 10);
function rate(rows: Group[], age: number) {
  const ready = rows.filter((g) => g.observed > g.day + age);
  const hits = sum(ready, (g) => g[`d${age}`] || 0),
    n = sum(ready, (g) => g.n);
  return { hits, n, value: n ? (100 * hits) / n : null };
}
function pct(v: number | null) {
  return v === null ? "N/A" : num(v) + "%";
}
function time(rows: Group[]) {
  const done = rows.filter((g) => g.path !== "unknown"),
    n = sum(done, (g) => g.n);
  const avg = (fn: (g: Group) => number) => (n ? sum(done, fn) / n : 0);
  return {
    n,
    seconds: avg((g) => g.seconds),
    channels: [
      avg((g) => g.city),
      avg((g) => g.lab),
      avg((g) => g.seconds - g.city - g.lab),
    ],
  };
}
export function Review({
  project,
  api,
  explore,
}: {
  project: string;
  api: (path: string, method?: string, data?: unknown) => Promise<any>;
  explore: () => void;
}) {
  const [data, setData] = useState<Snapshot>(),
    [error, setError] = useState(false);
  const [view, setView] = useState(0),
    [current, setCurrent] = useState(""),
    [previous, setPrevious] = useState("");
  const [age, setAge] = useState(7);
  useEffect(() => {
    let dead = false;
    const load = () =>
      api("/" + project + "/cohorts")
        .then((d) => {
          if (!dead) {
            setData(d);
            setError(false);
          }
        })
        .catch(() => {
          if (!dead) setError(true);
        });
    load();
    const timer = setInterval(load, 15000);
    return () => {
      dead = true;
      clearInterval(timer);
    };
  }, [project, api]);
  const all = data?.rows || [],
    builds = [...new Set(all.map((g) => g.build))].sort(
      (a, b) => Number(b.slice(1)) - Number(a.slice(1)),
    );
  const latest = builds.includes(current) ? current : builds[0];
  const prior =
    builds.includes(previous) && previous !== latest
      ? previous
      : builds.find((x) => x !== latest);
  const [path, setPath] = useState("all"),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const [order, setOrder] = useState("recent"),
    [counts, setCounts] = useState(false);
  const [sort, setSort] = useState("attacks"),
    [search, setSearch] = useState("");
  const paths = ["none", "one", "repeat", "unknown"],
    labels = ["No attacks", "One attack", "Multiple attacks", "Exit missing"];
  const pages = [
    "Retention",
    "Time spent",
    "Player paths",
    "City records",
    "Query builder",
    "Dashboard",
    "Releases",
    "Frequency",
    "Economy",
    "Experiments",
  ];
  const filtered = all.filter(
    (g) =>
      (!from || date(g.day) >= from) &&
      (!to || date(g.day) <= to) &&
      (path === "all" || g.path === path),
  );
  const groups = [latest, prior]
    .filter(Boolean)
    .map((b) => filtered.filter((g) => g.build === b));
  const main = groups[0] || [],
    base = groups[1] || [],
    metric = rate(main, age),
    other = rate(base, age);
  const total = sum(main, (g) => g.n),
    delta =
      metric.value !== null && other.value !== null
        ? metric.value - other.value
        : null;
  const series = groups.map((g) => milestones.map((m) => rate(g, m)));
  const colors = ["#315aca", "#c16b27"];
  const days = groups
    .flatMap((g) =>
      [...new Set(g.map((r) => r.day))].map((d) =>
        g.filter((r) => r.day === d),
      ),
    )
    .sort((a, b) =>
      order === "recent"
        ? b[0].day - a[0].day
        : order === "size"
          ? sum(b, (g) => g.n) - sum(a, (g) => g.n)
          : (rate(b, age).value ?? -1) - (rate(a, age).value ?? -1),
    );
  const matrix = days.map((g) => [
    date(g[0].day),
    g[0].build,
    sum(g, (r) => r.n),
    ...milestones.map((d) => {
      const r = rate(g, d);
      return r.n ? (counts ? r.hits : pct(r.value)) : "N/A";
    }),
  ]);
  const sessions = groups.map(time);
  const city = (data?.records || [])
    .filter((r) => r.kind.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) =>
      sort === "coins"
        ? b.coins / b.attacks - a.coins / a.attacks
        : sort === "lots"
          ? b.lots - a.lots
          : b.attacks - a.attacks,
    );
  const segments = paths.map((k, i) => [
    labels[i],
    ...groups.flatMap((g) => {
      const r = rate(
        g.filter((x) => x.path === k),
        age,
      );
      return [r.hits, r.n, pct(r.value)];
    }),
  ]);
  const titles = [
    ["Entry date", "Build", "Players", ...milestones.map((m) => "D" + m)],
    ["Build", "Exits", "City (s)", "Lab (s)", "Unclassified (s)", "Mean (s)"],
    [
      "First session",
      ...groups.flatMap((_, i) => [
        "Returns",
        "Eligible",
        (i ? prior : latest) + " D" + age,
      ]),
    ],
    ["Disaster", "Attacks", "Coins", "Coins per attack", "Most lots"],
  ][view];
  const rows =
    view === 0
      ? matrix
      : view === 1
        ? sessions.map((s, i) => [
            i ? prior : latest,
            s.n,
            ...[...s.channels, s.seconds].map((v) =>
              s.n ? +v.toFixed(1) : "N/A",
            ),
          ])
        : view === 2
          ? segments
          : city.map((r) => [
              r.kind,
              r.attacks,
              r.coins,
              +(r.coins / r.attacks).toFixed(1),
              r.lots,
            ]);
  function csv() {
    const blob = new Blob(
      [
        [titles, ...rows]
          .map((r) =>
            r.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(","),
          )
          .join("\n"),
      ],
      { type: "text/csv" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = pages[view] + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const top = Math.max(
    10,
    Math.ceil(Math.max(0, ...series.flat().map((r) => r.value || 0)) / 10) * 10,
  );
  const x = (i: number) => 52 + i * 146,
    y = (v: number) => 191 - (174 * v) / top;
  function reset() {
    setCurrent("");
    setPrevious("");
    setPath("all");
    setFrom("");
    setTo("");
    setAge(7);
    setCounts(false);
    setOrder("recent");
    setSort("attacks");
    setSearch("");
  }
  return (
    <div className="review">
      <nav>
        <strong>GamePulse</strong>
        <div className="gameName">Destroy A City With Disasters</div>
        <small>Analysis</small>
        {pages.map((p, i) => (
          <button
            key={p}
            aria-pressed={view === i}
            onClick={() => {
              setView(i);
              if (i === 2) setPath("all");
            }}
          >
            {p}
          </button>
        ))}
        <small>Tools</small>
        <button onClick={explore}>Event explorer</button>
      </nav>
      <div className="desk">
        {view >= 4 ? (
          <Workbench
            key={project}
            {...{ project, view, api, setView, builds }}
            rows={all}
            failed={error}
            loading={!data}
          />
        ) : (
          <>
            <div className="rhead">
              <h1>{pages[view]}</h1>
              <span>
                {project === "preview"
                  ? "Example workspace"
                  : project === "city_live"
                    ? "Live project"
                    : "Test project"}
              </span>
              <button onClick={reset}>Reset</button>
              <button
                className="download"
                disabled={!rows.length}
                onClick={csv}
              >
                Export CSV
              </button>
            </div>
            <div className="controls">
              {view === 3 ? (
                <>
                  <label>
                    Disaster
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  <label>
                    Rank by
                    <select
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                    >
                      <option value="attacks">Attacks</option>
                      <option value="coins">Coins per attack</option>
                      <option value="lots">Most lots</option>
                    </select>
                  </label>
                  <p>All builds collected in the last 7 days</p>
                </>
              ) : (
                <>
                  <label>
                    First build
                    <select
                      value={latest || ""}
                      onChange={(e) => {
                        setCurrent(e.target.value);
                        setPrevious("");
                      }}
                    >
                      {builds.map((b) => (
                        <option key={b}>{b}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Compare with
                    <select
                      value={prior || ""}
                      onChange={(e) => setPrevious(e.target.value)}
                    >
                      {builds
                        .filter((b) => b !== latest)
                        .map((b) => (
                          <option key={b}>{b}</option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Joined from
                    <input
                      type="date"
                      value={from}
                      max={to}
                      onChange={(e) => setFrom(e.target.value)}
                    />
                  </label>
                  <label>
                    Through
                    <input
                      type="date"
                      min={from}
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                    />
                  </label>
                  {view !== 2 && (
                    <label>
                      First session
                      <select
                        value={path}
                        onChange={(e) => setPath(e.target.value)}
                      >
                        <option value="all">All players</option>
                        {paths.map((k, i) => (
                          <option key={k} value={k}>
                            {labels[i]}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {view !== 1 && (
                    <label>
                      Return day
                      <select
                        value={age}
                        onChange={(e) => setAge(+e.target.value)}
                      >
                        {milestones.map((d) => (
                          <option key={d} value={d}>
                            Day {d}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}
            </div>
            {error && (
              <p role="alert">Refresh failed. Check the local service.</p>
            )}
            <article>
              {!data ? (
                <h2>Loading local history</h2>
              ) : view !== 3 && !days.length ? (
                <>
                  <h2>
                    {all.length
                      ? "No matching cohorts"
                      : "Waiting for the first session"}
                  </h2>
                  <p>
                    {all.length
                      ? "Widen the dates or reset filters."
                      : "Join a new published server and keep the collector open for five minutes."}
                  </p>
                </>
              ) : (
                <>
                  {view === 0 && (
                    <div className="plotGrid">
                      <div>
                        <h2>Return rate by day</h2>
                        <div className="seriesKey">
                          {groups.map((g, i) => (
                            <span key={i} style={{ color: colors[i] }}>
                              {i ? prior : latest}{" "}
                              <small>{num(sum(g, (r) => r.n))} players</small>
                            </span>
                          ))}
                        </div>
                        <svg
                          className="curve"
                          viewBox="0 0 675 225"
                          role="img"
                          aria-label="Exact day return rates. Select a day below to inspect sample sizes."
                        >
                          {[0, 1, 2, 3, 4].map((i) => (
                            <g key={i}>
                              <path
                                d={"M45 " + y((i * top) / 4) + "H660"}
                                stroke="#e3e8ef"
                              />
                              <text x="0" y={y((i * top) / 4) + 4}>
                                {num((i * top) / 4)}%
                              </text>
                            </g>
                          ))}
                          <path
                            stroke="#99a8bc"
                            strokeDasharray="4 4"
                            d={"M" + x(milestones.indexOf(age)) + " 12v179"}
                          />
                          {series.map((arr, j) => (
                            <g key={j}>
                              {arr.map((r, i) => {
                                const last = arr[i - 1]?.value;
                                return r.value === null ? null : (
                                  <g key={i}>
                                    {last != null && (
                                      <line
                                        x1={x(i - 1)}
                                        y1={y(last)}
                                        x2={x(i)}
                                        y2={y(r.value)}
                                        stroke={colors[j]}
                                        strokeWidth="3"
                                        strokeDasharray={j ? "7 4" : undefined}
                                      />
                                    )}
                                    <circle
                                      cx={x(i)}
                                      cy={y(r.value)}
                                      r={age === milestones[i] ? 6 : 4}
                                      stroke="white"
                                      strokeWidth="2"
                                      fill={colors[j]}
                                    >
                                      <title>
                                        {j ? prior : latest} D{milestones[i]}{" "}
                                        {pct(r.value)} ({r.hits}/{r.n})
                                      </title>
                                    </circle>
                                  </g>
                                );
                              })}
                            </g>
                          ))}
                          {milestones.map((d, i) => (
                            <g
                              key={d}
                              onClick={() => setAge(d)}
                              style={{ cursor: "pointer" }}
                            >
                              <text x={x(i)} y={214} textAnchor="middle">
                                D{d}
                              </text>
                              <rect
                                x={x(i) - 38}
                                y="0"
                                width="76"
                                height="225"
                                fill="transparent"
                              >
                                <title>
                                  {series
                                    .map(
                                      (a, j) =>
                                        (j ? prior : latest) +
                                        " " +
                                        pct(a[i].value),
                                    )
                                    .join(", ")}
                                </title>
                              </rect>
                            </g>
                          ))}
                        </svg>
                      </div>
                      <div className="detail">
                        <h2>Day {age} retention</h2>
                        <strong>{pct(metric.value)}</strong>
                        <p>
                          {metric.hits} returns from {metric.n} eligible players
                        </p>
                        {prior && (
                          <p>
                            {delta === null
                              ? "Comparison unavailable"
                              : (delta > 0 ? "+" : "") +
                                num(delta) +
                                " percentage points vs " +
                                prior}
                          </p>
                        )}
                        <p>{total - metric.n} awaiting a full window</p>
                        <div className="dayBtns">
                          {milestones.map((d) => (
                            <button
                              key={d}
                              aria-pressed={d === age}
                              onClick={() => setAge(d)}
                            >
                              D{d}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                  {view === 1 && (
                    <>
                      <h2>Average first session</h2>
                      <p>
                        City and lab actions count for up to 15 seconds each.
                        Unclassified time can include other gameplay. Missing
                        exits are excluded.
                      </p>
                      {sessions.map((s, i) => (
                        <div key={i}>
                          {i ? prior : latest}
                          <div className="parts">
                            {s.channels.map((v, k) => (
                              <span
                                key={k}
                                style={{
                                  width:
                                    (100 * v) /
                                      Math.max(
                                        1,
                                        ...sessions.map((g) => g.seconds),
                                      ) +
                                    "%",
                                  background: [colors[0], colors[1], "#cad3e1"][
                                    k
                                  ],
                                }}
                                title={titles[k + 2] + " " + num(v)}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                  {view === 2 && (
                    <>
                      <h2>Returns by first session attacks</h2>
                      <p>
                        Compare activity groups within each build. Motivation
                        may explain some differences.
                      </p>
                    </>
                  )}
                  {view === 3 && (
                    <>
                      <h2>Disaster performance</h2>
                      <p>
                        Recorded city attacks only. Desktop downtime can leave
                        gaps.
                      </p>
                    </>
                  )}
                  <div className="tableTitle">
                    <h2>
                      {
                        [
                          "Daily cohorts",
                          "Seconds per completed session",
                          "Day " + age + " breakdown",
                          "Rankings",
                        ][view]
                      }
                    </h2>
                    {view === 0 && (
                      <>
                        <button onClick={() => setCounts(!counts)}>
                          {counts ? "Show rates" : "Show counts"}
                        </button>
                        <select
                          aria-label="Order cohorts"
                          value={order}
                          onChange={(e) => setOrder(e.target.value)}
                        >
                          <option value="recent">Newest first</option>
                          <option value="size">Largest first</option>
                          <option value="rate">Highest D{age}</option>
                        </select>
                      </>
                    )}
                  </div>
                  <div className="scrollTable">
                    <table>
                      <thead>
                        <tr>
                          {titles.map((t, i) => (
                            <th key={i}>{t}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, i) => (
                          <tr key={i}>
                            {row.map((cell, j) => {
                              const r =
                                view === 0 && j >= 3
                                  ? rate(days[i], milestones[j - 3])
                                  : null;
                              return (
                                <td
                                  key={j}
                                  title={
                                    r
                                      ? r.n
                                        ? r.hits + " of " + r.n + " returned"
                                        : "Window incomplete"
                                      : undefined
                                  }
                                  style={
                                    r?.value != null
                                      ? {
                                          background:
                                            "rgba(52,104,211," +
                                            Math.min(0.42, r.value / 110) +
                                            ")",
                                        }
                                      : {}
                                  }
                                >
                                  {typeof cell === "number" ? num(cell) : cell}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {view === 0 && metric.n > 0 && (
                    <p>
                      {latest} D{age} retention has a 95% Wilson interval of{" "}
                      {interval(metric.hits, metric.n)}.
                    </p>
                  )}
                  {view === 0 && (
                    <p>
                      Exact UTC return days grouped by first observed build. N/A
                      means the window is incomplete. Returns on later builds
                      count.
                    </p>
                  )}
                </>
              )}
            </article>
          </>
        )}
      </div>
    </div>
  );
}
