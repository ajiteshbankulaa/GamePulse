import { Ask } from "./Ask";
import { forecast, anomalies, difference, wilson } from "./statistics";
import { useEffect, useState } from "react";
import type { Group } from "./Review";

const metrics = {
  d7: "Day 7 retention",
  d1: "Day 1 retention",
  d3: "Day 3 retention",
  d14: "Day 14 retention",
  d30: "Day 30 retention",
  n: "New players",
  seconds: "Mean first session (s)",
  net: "Net coins per exit",
  buyers: "Upgrade conversion",
  joins: "Week one sessions per player",
};
const dimensions = {
  build: "First build",
  path: "First session",
  day: "Entry date",
  arm: "Exposure",
};
const fields = {
  build: "First build",
  path: "First session",
  arm: "Exposure",
  since: "Joined on or after",
  until: "Joined through",
};
type Filter = {
  field: keyof typeof fields;
  op: "is" | "except";
  value: string;
};
type Report = {
  name: string;
  metric: keyof typeof metrics;
  by: keyof typeof dimensions;
  match: "all" | "any";
  filters: Filter[];
  pin: boolean;
};
type Config = {
  revision: number;
  reports: Report[];
  notes: { build: string; text: string }[];
};
const blank: Report = {
  name: "",
  metric: "d7",
  by: "build",
  match: "all",
  filters: [],
  pin: false,
};
const initial: Config = { revision: 0, reports: [], notes: [] };
const day = (v: number) => new Date(v * 86400000).toISOString().slice(0, 10);
const num = (v: number) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const pct = (v: number) => num(v * 100) + "%";
const paths: Record<string, string> = {
  none: "No attacks",
  one: "One attack",
  repeat: "Multiple attacks",
  unknown: "Exit missing",
  off: "No recorded exposure",
};
const labels = (o: Record<string, string>) =>
  Object.entries(o).map(([k, v]) => (
    <option key={k} value={k}>
      {v}
    </option>
  ));
const sum = (rows: Group[], f: (r: Group) => number) =>
  rows.reduce((s, r) => s + f(r), 0);
const count = (rows: Group[]) => sum(rows, (r) => r.n);
function select(rows: Group[], q: Report) {
  return rows.filter(
    (r) =>
      !q.filters.length ||
      q.filters[q.match === "all" ? "every" : "some"]((f) => {
        const ok =
          f.field === "since"
            ? day(r.day) >= f.value
            : f.field === "until"
              ? day(r.day) <= f.value
              : (r[f.field] || "off") === f.value;
        return f.op === "is" ? ok : !ok;
      }),
  );
}
export function interval(h: number, n: number) {
  const bounds = wilson(h, n);
  return bounds ? bounds.map(pct).join(" to ") : "N/A";
}
function measure(rows: Group[], metric: Report["metric"]) {
  let n = count(rows),
    h = 0,
    rate = false;
  if (metric === "n") h = n;
  else if (metric === "seconds") {
    const complete = rows.filter((g) => g.path !== "unknown");
    n = count(complete);
    h = sum(complete, (g) => g.seconds);
  } else if (metric === "joins") {
    const mature = rows.filter((g) => g.observed >= g.day + 7);
    n = sum(mature, (g) => g.tracked || 0);
    h = sum(mature, (g) => g.joins || 0);
  } else if (metric === "net" || metric === "buyers") {
    n = sum(rows, (g) => g.measured || 0);
    rate = metric === "buyers";
    h = sum(rows, (g) =>
      rate ? g.buyers || 0 : (g.earned || 0) - (g.spent || 0),
    );
  } else {
    const mature = rows.filter(
      (g) => g.observed > g.day + Number(metric.slice(1)),
    );
    n = count(mature);
    h = sum(mature, (g) => g[metric] || 0);
    rate = true;
  }
  const value = metric === "n" ? n : n ? h / n : 0;
  return {
    n,
    h,
    value,
    label: !n ? "N/A" : rate ? pct(value) : num(value),
    ci: rate ? interval(h, n) : "",
  };
}
function breakdown(rows: Group[], by: Report["by"]) {
  const map = new Map<string, Group[]>();
  for (const row of rows) {
    const key = by === "day" ? day(row.day) : row[by] || "off";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(row);
  }
  return [...map.entries()].sort(([a], [b]) =>
    b.localeCompare(a, "en", { numeric: true }),
  );
}
function Grid({
  headers,
  values,
}: {
  headers: string[];
  values: React.ReactNode[][];
}) {
  return values.length ? (
    <div className="scrollTable">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {values.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p>No matching observations. Check the filters and collection window.</p>
  );
}
function Result({ rows, q }: { rows: Group[]; q: Report }) {
  const split = breakdown(rows, q.by).map(([key, group]) => ({
    key,
    ...measure(group, q.metric),
  }));
  const peak = Math.max(0.001, ...split.map((s) => Math.abs(s.value)));
  const ci = split.some((s) => s.ci);
  return (
    <>
      <div className="tableTitle">
        <h2>
          {metrics[q.metric]} by {dimensions[q.by].toLowerCase()}
        </h2>
        <span>{num(count(rows))} players</span>
      </div>
      <Grid
        headers={[
          dimensions[q.by],
          "Eligible",
          "Value",
          ...(ci ? ["95% Wilson interval"] : []),
        ]}
        values={split.map((s) => [
          paths[s.key] || s.key,
          num(s.n),
          <div className="meter">
            <span
              style={{
                width: (Math.abs(s.value) * 100) / peak + "%",
                background: s.value < 0 ? "#e6a580" : "#adc8fd",
              }}
            />
            <span>{s.label}</span>
          </div>,
          ...(ci ? [s.ci] : []),
        ])}
      />
      {q.metric === "joins" && (
        <p>
          Complete first seven UTC days only. Counts stop at eight sessions per
          player.
        </p>
      )}
      {ci && (
        <p>
          Only complete observations contribute. Small samples have wide
          intervals.
        </p>
      )}
    </>
  );
}
export function Workbench({
  project,
  view,
  api,
  setView,
  rows,
  builds,
  failed,
  loading,
}: {
  project: string;
  view: number;
  api: (p: string, m?: string, d?: unknown) => Promise<Config>;
  setView: (i: number) => void;
  rows: Group[];
  builds: string[];
  failed: boolean;
  loading: boolean;
}) {
  const [config, setConfig] = useState<Config>(initial),
    [q, set] = useState<Report>(blank);
  const [busy, lock] = useState(true),
    [message, msg] = useState(""),
    [build, pick] = useState(""),
    [note, write] = useState("");
  const [experiment, choose] = useState("");
  const preview = project === "preview",
    url = "/" + project + "/settings",
    local = "pulse:preview:reports:1";
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const c = preview
          ? JSON.parse(localStorage.getItem(local) || "null") || initial
          : await api(url);
        if (active) {
          setConfig(c);
          lock(false);
        }
      } catch {
        if (active)
          msg("Cannot load saved reports. Reopen this view to retry.");
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [api, url, preview]);
  async function save(changes: Partial<Config>) {
    lock(true);
    msg("");
    try {
      const next = { ...config, ...changes };
      if (preview) localStorage.setItem(local, JSON.stringify(next));
      setConfig(preview ? next : await api(url, "POST", next));
      msg("Saved");
    } catch {
      msg(
        "Save failed. Check owner access, limits or changes in another window. Reload before retrying.",
      );
    } finally {
      lock(false);
    }
  }
  const { reports, notes } = config;
  const filtered = select(rows, q);
  const options = {
    build: builds,
    path: ["none", "one", "repeat", "unknown"],
    arm: [...new Set(rows.map((g) => g.arm || "off"))],
    since: [
      day(
        Math.min(...rows.map((g) => g.day), Math.floor(Date.now() / 86400000)),
      ),
    ],
    until: [day(Math.floor(Date.now() / 86400000))],
  };
  const condition = (field: Filter["field"]): Filter => ({
    field,
    value: options[field][0] || "",
    op: "is",
  });
  function change(i: number, f: Filter) {
    set({ ...q, filters: q.filters.map((x, j) => (i === j ? f : x)) });
  }
  const name = q.name.trim(),
    exists = reports.find((r) => r.name === name);
  function store() {
    const report = { ...q, name, pin: exists?.pin || false };
    save({
      reports: exists
        ? reports.map((r) => (r === exists ? report : r))
        : [...reports, report],
    });
  }
  const pins = reports.filter((r) => r.pin);
  const release = build || builds[0];
  const saved = notes.find((n) => n.build === release)?.text || "";
  const releases = breakdown(filtered, "build");
  const tests = [
    ...new Set(
      rows.flatMap((g) => (g.arm?.includes(":") ? [g.arm.split(":")[0]] : [])),
    ),
  ];
  const active = experiment || tests[0];
  const arms = ["A", "B"].map((a) =>
    rows.filter((g) => g.arm === active + ":" + a),
  );
  const sizes = arms.map(count),
    total = sizes[0] + sizes[1];
  const gap = difference(measure(arms[0], "d7"), measure(arms[1], "d7"));
  const prediction = view === 10 ? forecast(filtered) : null;
  const alerts = view === 11 ? anomalies(filtered) : [];
  const titles = [
    "Query builder",
    "Dashboard",
    "Releases",
    "Frequency",
    "Economy",
    "Experiments",
    "Return risk",
    "Anomalies",
    "Ask GamePulse",
    "Model checks",
  ];
  return (
    <div className="work">
      <div className="rhead">
        <h1>{titles[view - 4]}</h1>
      </div>
      {failed && (
        <p role="alert">Refresh failed. Displayed data may be stale.</p>
      )}
      {message && <p role="status">{message}</p>}
      {loading ? (
        <p>Loading history</p>
      ) : (
        <>
          {view >= 12 && (
            <Ask
              key={view}
              diagnostics={view === 13}
              run={(question) =>
                api("/" + project + "/ask", "POST", { question })
              }
            />
          )}
          {view < 12 && view !== 5 && view !== 9 && (
            <>
              <div className="controls">
                <label>
                  Saved report
                  <select
                    value={exists?.name || ""}
                    onChange={(e) =>
                      set(
                        reports.find((r) => r.name === e.target.value) || blank,
                      )
                    }
                  >
                    <option value="">New report</option>
                    {reports.map((r) => (
                      <option key={r.name}>{r.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Apply segment
                  <select
                    value=""
                    onChange={(e) => {
                      const r = reports.find((r) => r.name === e.target.value);
                      if (r)
                        set({
                          ...q,
                          name: "",
                          filters: r.filters,
                          match: r.match,
                        });
                    }}
                  >
                    <option value="">Copy filters from</option>
                    {reports.map((r) => (
                      <option key={r.name}>{r.name}</option>
                    ))}
                  </select>
                </label>
                {view === 4 && (
                  <>
                    <label>
                      Measure
                      <select
                        value={q.metric}
                        onChange={(e) =>
                          set({
                            ...q,
                            metric: e.target.value as Report["metric"],
                          })
                        }
                      >
                        {labels(metrics)}
                      </select>
                    </label>
                    <label>
                      Group by
                      <select
                        value={q.by}
                        onChange={(e) =>
                          set({ ...q, by: e.target.value as Report["by"] })
                        }
                      >
                        {labels(dimensions)}
                      </select>
                    </label>
                  </>
                )}
                <button
                  onClick={() => {
                    set(blank);
                    msg("");
                  }}
                >
                  Reset
                </button>
              </div>
              <div className="conditions">
                <div className="filterLine">
                  <h2>Player filters</h2>
                  <select
                    aria-label="Match"
                    value={q.match}
                    onChange={(e) =>
                      set({ ...q, match: e.target.value as Report["match"] })
                    }
                  >
                    <option value="all">Match all</option>
                    <option value="any">Match any</option>
                  </select>
                  <button
                    disabled={!rows.length || q.filters.length >= 8}
                    onClick={() =>
                      set({ ...q, filters: [...q.filters, condition("build")] })
                    }
                  >
                    Add condition
                  </button>
                </div>
                {q.filters.map((f, i) => (
                  <div className="filterLine" key={i}>
                    <select
                      aria-label="Filter field"
                      value={f.field}
                      onChange={(e) =>
                        change(i, condition(e.target.value as Filter["field"]))
                      }
                    >
                      {labels(fields)}
                    </select>
                    <select
                      aria-label="Operator"
                      value={f.op}
                      onChange={(e) =>
                        change(i, { ...f, op: e.target.value as Filter["op"] })
                      }
                    >
                      <option value="is">Include</option>
                      <option value="except">Exclude</option>
                    </select>
                    {f.field === "since" || f.field === "until" ? (
                      <input
                        type="date"
                        aria-label="Filter date"
                        value={f.value}
                        onChange={(e) =>
                          change(i, { ...f, value: e.target.value })
                        }
                      />
                    ) : (
                      <select
                        aria-label="Filter value"
                        value={f.value}
                        onChange={(e) =>
                          change(i, { ...f, value: e.target.value })
                        }
                      >
                        {[...new Set([...options[f.field], f.value])].map(
                          (v) => (
                            <option key={v} value={v}>
                              {paths[v] || v}
                            </option>
                          ),
                        )}
                      </select>
                    )}
                    <button
                      onClick={() =>
                        set({
                          ...q,
                          filters: q.filters.filter((_, j) => j !== i),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {view === 4 && (
            <>
              <Result rows={filtered} q={q} />
              <div className="filterLine actions">
                <input
                  aria-label="Report name"
                  placeholder="Report name"
                  maxLength={48}
                  value={q.name}
                  onChange={(e) => set({ ...q, name: e.target.value })}
                />
                <button
                  className="download"
                  disabled={
                    busy ||
                    !name ||
                    (!exists && reports.length >= 24) ||
                    q.filters.some((f) => !f.value)
                  }
                  onClick={store}
                >
                  {exists ? "Update report" : "Save report"}
                </button>
                {exists && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      save({
                        reports: reports.map((r) =>
                          r === exists ? { ...r, pin: !r.pin } : r,
                        ),
                      })
                    }
                  >
                    {exists.pin ? "Unpin" : "Pin to dashboard"}
                  </button>
                )}
                {exists && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (confirm("Delete " + name + "?"))
                        save({ reports: reports.filter((r) => r !== exists) });
                    }}
                  >
                    Delete report
                  </button>
                )}
              </div>
              <p>
                Save the measure and filters together. Apply the same filters to
                another measure using Apply segment.
              </p>
            </>
          )}
          {view === 5 && (
            <>
              <div className="tableTitle">
                <h2>Pinned reports</h2>
                <button onClick={() => setView(4)}>Open query builder</button>
              </div>
              {!pins.length && (
                <p>Save a report and pin it here to follow your own metrics.</p>
              )}
              {pins.map((r, i) => (
                <article key={r.name}>
                  <div className="tableTitle">
                    <h2>{r.name}</h2>
                    <button
                      onClick={() => {
                        set(r);
                        setView(4);
                      }}
                    >
                      Edit
                    </button>
                    {i > 0 && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          save({
                            reports: reports.map((x) =>
                              x === r ? pins[i - 1] : x === pins[i - 1] ? r : x,
                            ),
                          })
                        }
                      >
                        Move up
                      </button>
                    )}
                    <button
                      disabled={busy}
                      onClick={() =>
                        save({
                          reports: reports.map((x) =>
                            x === r ? { ...x, pin: false } : x,
                          ),
                        })
                      }
                    >
                      Unpin
                    </button>
                  </div>
                  <p>
                    {r.filters
                      .map(
                        (f) =>
                          (f.op === "except" ? "Exclude " : "") +
                          fields[f.field] +
                          " " +
                          (paths[f.value] || f.value),
                      )
                      .join(r.match === "all" ? " and " : " or ") ||
                      "All players"}
                  </p>
                  <Result rows={select(rows, r)} q={r} />
                </article>
              ))}
            </>
          )}
          {view === 6 && (
            <>
              <div className="tableTitle">
                <h2>Release history</h2>
              </div>
              <Grid
                headers={[
                  "Build",
                  "First observed UTC",
                  "Players",
                  "D1",
                  "D7",
                  "D30",
                  "Release note",
                ]}
                values={releases.map(([b, g]) => [
                  b,
                  day(Math.min(...g.map((r) => r.day))),
                  num(count(g)),
                  measure(g, "d1").label,
                  measure(g, "d7").label,
                  measure(g, "d30").label,
                  notes.find((n) => n.build === b)?.text || "",
                ])}
              />
              <p>
                Dates reflect the selected entries. Different audiences can
                explain differences between builds.
              </p>
              <div className="filterLine actions">
                <select
                  aria-label="Annotate build"
                  value={release || ""}
                  onChange={(e) => {
                    pick(e.target.value);
                    write(
                      notes.find((n) => n.build === e.target.value)?.text || "",
                    );
                  }}
                >
                  {builds.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
                <input
                  aria-label="Release note"
                  placeholder="What changed in this build?"
                  maxLength={200}
                  value={build ? note : saved}
                  onChange={(e) => {
                    pick(release);
                    write(e.target.value);
                  }}
                />
                <button
                  disabled={busy || !release || !build || note === saved}
                  onClick={() =>
                    save({
                      notes: [
                        ...notes.filter((n) => n.build !== release),
                        ...(note.trim()
                          ? [{ build: release, text: note.trim() }]
                          : []),
                      ],
                    })
                  }
                >
                  {note.trim() || !saved ? "Save note" : "Delete note"}
                </button>
              </div>
            </>
          )}
          {view === 7 && (
            <>
              <div className="tableTitle">
                <h2>First seven UTC days</h2>
              </div>
              <Grid
                headers={[
                  "Build",
                  "Eligible",
                  "Sessions",
                  "Sessions per player",
                  "Rejoined",
                  "Rejoin rate",
                  "At cap",
                ]}
                values={releases.map(([b, g]) => {
                  const mature = g.filter((r) => r.observed >= r.day + 7),
                    v = measure(g, "joins"),
                    re = sum(mature, (r) => r.rejoined || 0);
                  return [
                    b,
                    num(v.n),
                    v.n ? num(v.h) : "N/A",
                    v.label,
                    v.n ? num(re) : "N/A",
                    v.n ? pct(re / v.n) : "N/A",
                    v.n ? num(sum(mature, (r) => r.capped || 0)) : "N/A",
                  ];
                })}
              />
              <p>
                Rejoins include same day reconnects. Each player counts up to
                eight sessions. Totals are lower bounds when anyone reaches the
                cap. Only complete weeks with tracking are eligible.
              </p>
            </>
          )}
          {view === 8 && (
            <>
              <div className="tableTitle">
                <h2>First session economy</h2>
              </div>
              <Grid
                headers={[
                  "Build",
                  "Measured exits",
                  "Earned",
                  "Spent",
                  "Net",
                  "Upgrades",
                  "Buyers",
                  "Conversion",
                  "95% Wilson interval",
                ]}
                values={releases.map(([b, g]) => {
                  const e = sum(g, (r) => r.earned || 0),
                    s = sum(g, (r) => r.spent || 0),
                    v = measure(g, "buyers");
                  return [
                    b,
                    num(v.n),
                    ...[e, s, e - s, sum(g, (r) => r.upgrades || 0), v.h].map(
                      (x) => (v.n ? num(x) : "N/A"),
                    ),
                    v.label,
                    v.ci,
                  ];
                })}
              />
              <p>
                Coin transactions logged by the server. Buyers completed at
                least one upgrade. Missing exits are excluded.
              </p>
              <Result
                rows={filtered}
                q={{ ...q, metric: "buyers", by: "path" }}
              />
            </>
          )}
          {view === 10 && (
            <>
              <div className="tableTitle">
                <h2>Who is less likely to return on day seven?</h2>
              </div>
              <p>
                Estimates use completed first sessions. Missing day seven does
                not mean a player has quit permanently.
              </p>
              {!prediction ? (
                <p>
                  Waiting for seven mature entry dates and 100 completed first
                  sessions.
                </p>
              ) : (
                <>
                  <Grid
                    headers={[
                      "First session",
                      "Training players",
                      "D7 absence risk",
                      "Awaiting D7",
                      "Expected absences",
                    ]}
                    values={prediction.groups
                      .filter((g) => g.n || g.pending)
                      .map((g) => [
                        paths[g.path],
                        num(g.n),
                        g.n >= 30 ? pct(g.risk) : "Too few players",
                        num(g.pending),
                        g.n >= 30 && g.pending
                          ? num(g.pending * g.risk)
                          : "N/A",
                      ])}
                  />
                  <p>
                    Estimates combine observed outcomes for each attack group
                    with 30 observations at the overall rate. The model excludes
                    missing exits.
                  </p>
                  <h2>Does first session behavior improve predictions?</h2>
                  {prediction.score ? (
                    <>
                      <p>
                        Last seven mature entry dates from{" "}
                        {day(prediction.score.cutoff)} UTC,{" "}
                        {num(prediction.score.n)} players. Lower Brier scores
                        are better.
                      </p>
                      <Grid
                        headers={["Model", "Brier score"]}
                        values={[
                          [
                            "Attack segments",
                            prediction.score.model.toFixed(5),
                          ],
                          ["Overall average", prediction.score.base.toFixed(5)],
                        ]}
                      />
                      <p>
                        {prediction.score.model < prediction.score.base
                          ? "Segments scored better on this window."
                          : "The overall average matched or beat the segments. Use the average for planning."}
                      </p>
                    </>
                  ) : (
                    <p>More history needed for a separate evaluation period.</p>
                  )}
                </>
              )}
            </>
          )}
          {view === 11 && (
            <>
              <div className="tableTitle">
                <h2>Unusual changes in day one retention</h2>
                <span>{alerts.filter((a) => a.flag).length} flagged dates</span>
              </div>
              <p>
                Each entry date needs 50 players and a complete return day. The
                baseline uses 7 to 14 earlier qualifying dates. Scores of 3.5 or
                more in either direction warrant a closer look.
              </p>
              {!alerts.length ? (
                <p>Waiting for eight qualifying dates.</p>
              ) : (
                <Grid
                  headers={[
                    "Entry date UTC",
                    "Players",
                    "D1 rate",
                    "Prior median",
                    "Score",
                    "Review",
                  ]}
                  values={alerts.map((a) => [
                    day(a.day),
                    num(a.n),
                    pct(a.rate),
                    pct(a.center),
                    num(a.z),
                    a.flag ? (
                      <strong>{a.z < 0 ? "Drop" : "Increase"}</strong>
                    ) : (
                      "Typical"
                    ),
                  ])}
                />
              )}
              <p>
                Check missing server uploads, audience changes and releases
                before attributing a shift to gameplay.
              </p>
            </>
          )}
          {view === 9 && (
            <>
              <div className="controls">
                <label>
                  Experiment
                  <select
                    value={active || ""}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {tests.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
              </div>
              {!active ? (
                <p>
                  No first session exposures recorded. Enable a server
                  experiment after choosing its target metric.
                </p>
              ) : (
                <>
                  <h2>Exposed players</h2>
                  <p>
                    {num(total)} recorded exits.{" "}
                    {total < 20
                      ? "Too few observations to check the split."
                      : (sizes[0] - sizes[1]) ** 2 / total > 3.841
                        ? "Check assignment or missing exits. The split differs from 50/50 at the 5% level."
                        : "No split imbalance detected at the 5% level."}
                  </p>
                  <Grid
                    headers={[
                      "Arm",
                      "Players",
                      "D7 eligible",
                      "D7 returns",
                      "D7 retention",
                      "95% Wilson interval",
                      "Mean seconds",
                      "Net coins per exit",
                      "Upgrade rate",
                    ]}
                    values={arms.map((g, i) => {
                      const v = measure(g, "d7");
                      return [
                        i ? "B" : "A",
                        num(count(g)),
                        num(v.n),
                        num(v.h),
                        v.label,
                        v.ci,
                        measure(g, "seconds").label,
                        measure(g, "net").label,
                        measure(g, "buyers").label,
                      ];
                    })}
                  />
                  <h2>Day seven retention difference</h2>
                  <p>
                    {gap
                      ? "B minus A is " +
                        num(100 * gap[0]) +
                        " percentage points. The 95% Newcombe interval is " +
                        num(100 * gap[1]) +
                        " to " +
                        num(100 * gap[2]) +
                        " points. " +
                        (gap[1] <= 0 && gap[2] >= 0
                          ? "The interval includes zero."
                          : "Check the split and exposure quality before acting.")
                      : "Waiting for mature players in both arms."}
                  </p>
                  <p>
                    All builds and dates. Only recorded exposures with exits
                    count. Check missing exits and group assignment before
                    interpreting a difference.
                  </p>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
