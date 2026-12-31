import { useEffect, useRef, useState } from "react";
import { Row, Query, Schema, labels, numeric, download, keyOf } from "./model";
const fmt = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const time = (s: string, h: number) =>
  new Date(s)
    .toISOString()
    .slice(h >= 24 ? 5 : 11, 16)
    .replace("T", " ");
function Plot({
  rows,
  hours,
  dark,
}: {
  rows: Row[];
  hours: number;
  dark: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false,
      remove = () => {};
    import("echarts").then((ec) => {
      if (!el.current || disposed) return;
      const chart = ec.init(el.current, null, { renderer: "svg" });
      const color = dark ? "#adb9d3" : "#64748b";
      chart.setOption({
        animation: !window.matchMedia("(prefers-reduced-motion: reduce)")
          .matches,
        animationDuration: 390,
        animationEasing: "cubicOut",
        animationDelay: (i: number) => Math.min(120, i * 6),
        grid: { left: 44, right: 18, bottom: 36, top: 14 },
        tooltip: { trigger: "axis", renderMode: "richText" },
        xAxis: {
          type: "category",
          data: rows.map((r) => time(r.bucket!, hours)),
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color, hideOverlap: true },
        },
        yAxis: {
          type: "value",
          minInterval: 1,
          axisLabel: { color },
          splitLine: {
            lineStyle: { type: "dashed", color: dark ? "#394155" : "#e5eaf0" },
          },
        },
        series: [
          {
            name: "Events",
            type: "bar",
            barMaxWidth: 34,
            itemStyle: { borderRadius: [4, 4, 0, 0], color: "#7467eb" },
            data: rows.map((r) => r.events),
          },
        ],
      });
      const obs = new ResizeObserver(() => chart.resize());
      obs.observe(el.current);
      remove = () => {
        obs.disconnect();
        chart.dispose();
      };
    });
    return () => {
      disposed = true;
      remove();
    };
  }, [rows, hours, dark]);
  return (
    <div
      className="plot"
      role="img"
      aria-label="Event counts per observed UTC interval. Table below."
      ref={el}
    />
  );
}
export function Report({
  schema,
  read,
  dark,
  sandbox,
  revision,
  onActivity,
}: {
  schema: Schema;
  read: (q: Query) => Promise<Row[]>;
  dark: boolean;
  sandbox: boolean;
  revision: number;
  onActivity: (value: string) => void;
}) {
  const dims = Object.keys(schema.properties).filter(
    (k) => !numeric(schema.properties[k]),
  );
  const metrics = Object.keys(schema.properties).filter((k) =>
    numeric(schema.properties[k]),
  );
  const [dimension, setDimension] = useState(schema.name === "mutation_roll" && dims.includes("weather") ? "weather" : dims[0] || ""),
    [measure, setMeasure] = useState(schema.name === "city_attack" && metrics.includes("coins") ? "coins" : metrics[0] || ""),
    [hours, setHours] = useState(24);
  const [filter, setFilter] = useState(""),
    [value, setValue] = useState(""),
    [rows, setRows] = useState<Row[]>([]),
    [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0),
    [stamp, setStamp] = useState("");
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    setRows([]);
    setError("");
    async function load() {
      try {
        const result = await read({
          name: schema.name,
          version: schema.version,
          dimension,
          measure,
          hours,
          filter,
          value,
        });
        if (!stop) {
          setRows((old) =>
            JSON.stringify(old) === JSON.stringify(result) ? old : result,
          );
          onActivity(
            [
              dimension,
              measure,
              hours,
              filter,
              value,
              refresh,
              result[0].events,
            ].join("/"),
          );
          setError("");
          setStamp(new Date().toISOString().slice(11, 19));
        }
      } catch {
        if (!stop) setError("Report unavailable. Data may be stale. Retrying…");
      }
      if (!stop) timer = setTimeout(load, 15000);
    }
    load();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [
    hours,
    dimension,
    measure,
    filter,
    value,
    refresh,
    schema,
    read,
    revision,
  ]);
  const total = rows[0],
    groups = rows
      .filter((r) => r.category !== null)
      .sort((a, b) => b.events - a.events),
    buckets = rows.filter((r) => r.bucket !== null);
  function csv() {
    const keys = Object.keys(total) as (keyof Row)[];
    download(
      schema.name + "-v" + schema.version + ".csv",
      [
        keys.join(","),
        ...rows.map((r) => keys.map((k) => r[k] ?? "").join(",")),
      ].join("\n"),
    );
  }
  return (
    <>
      <section className="panel filters">
        <label>
          Time range
          <select value={hours} onChange={(e) => setHours(+e.target.value)}>
            {[1, 6, 24, 168].map((h) => (
              <option key={h} value={h}>
                {h === 168 ? "Last 7 days" : "Last " + h + "h"}
              </option>
            ))}
          </select>
        </label>
        <label>
          Group by
          <select
            value={dimension}
            onChange={(e) => setDimension(e.target.value)}
          >
            <option value="">None</option>
            {dims.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Measure
          <select value={measure} onChange={(e) => setMeasure(e.target.value)}>
            <option value="">Count only</option>
            {metrics.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Filter
          <select
            value={filter ? filter + ":" + value : ""}
            onChange={(e) => {
              const [k, v] = e.target.value.split(":");
              setFilter(k);
              setValue(v || "");
            }}
          >
            <option value="">All values</option>
            {dims.flatMap((k) =>
              labels(schema.properties[k]).map((v) => (
                <option value={k + ":" + v} key={k + v}>
                  {k} = {v}
                </option>
              )),
            )}
          </select>
        </label>
        <button onClick={() => setRefresh((x) => x + 1)}>Refresh</button>
      </section>
      {error && <p role="alert">{error}</p>}
      {!total ? (
        <div className="panel waiting" role="status">
          <div className="meter" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          Loading report…
        </div>
      ) : !total.events ? (
        <section className="panel">
          <h2>No matching events</h2>
          <p>
            Clear filters, expand the time range or{" "}
            {sandbox
              ? "generate more samples."
              : "send a matching batch using your project's write key."}
          </p>
        </section>
      ) : (
        <>
          <div className="numbers">
            {[
              ["Events", total.events],
              ["Sessions", total.sessions],
              ...(measure
                ? [
                    ["Mean " + measure, total.average],
                    ["95th percentile", total.p95],
                  ]
                : [["Groups", groups.length]]),
            ].map(([label, n]) => (
              <section key={label as string} className="panel">
                <small>{label}</small>
                <strong>{fmt(n as number)}</strong>
              </section>
            ))}
          </div>
          {schema.name === "mutation_roll" && measure === "random_success" && (
            <section className="panel">
              <h2>How often did a random roll produce a mutation?</h2>
              <p>Guaranteed weather infusions are excluded. A bench fallback counts as a failed random roll. Upgrades and boosts can affect comparisons.</p>
              {groups.map((row) => (
                <p key={row.category}>
                  <strong>{row.category} · {fmt((row.average ?? 0) * 100)}%</strong>{" "}
                  ({fmt(row.total)} of {fmt(row.events)} rolls)
                  {row.events < 30 && " · Small sample"}
                </p>
              ))}
            </section>
          )}
          <div className="columns">
            <section className="panel">
              <div className="flex">
                <h2>Event volume</h2>
                <span>
                  UTC ·{" "}
                  {hours === 1
                    ? "5 min"
                    : hours === 6
                      ? "15 min"
                      : hours === 24
                        ? "hourly"
                        : "6 hours"}
                </span>
              </div>
              <Plot rows={buckets} hours={hours} dark={dark} />
              <details>
                <summary>View time buckets</summary>
                <p>Empty intervals are omitted.</p>
                <table>
                  <tbody>
                    {buckets.map((r) => (
                      <tr key={r.bucket}>
                        <td>{time(r.bucket!, hours)}</td>
                        <td>{r.events}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </section>
            <section className="panel">
              <h2>{dimension ? "Share by " + dimension : "Event share"}</h2>
              <div className="shares">
                {groups.map((r, i) => (
                  <div key={r.category}>
                    <div className="flex">
                      <b>{r.category}</b>
                      <span>
                        {fmt(r.events)} · {fmt((100 * r.events) / total.events)}
                        %
                      </span>
                    </div>
                    <div className="track">
                      <div
                        style={{
                          width: (r.events / total.events) * 100 + "%",
                          background: [
                            "#7868ec",
                            "#129c88",
                            "#5996e7",
                            "#e6a042",
                          ][i % 4],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <section className="panel">
            <div className="flex">
              <h2>{measure ? measure + " distribution" : "Group totals"}</h2>
              <button onClick={csv}>Export CSV</button>
            </div>
            <small className="hint">Scroll horizontally for all metrics.</small>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      dimension || "Group",
                      "Events",
                      "Sessions",
                      ...(measure ? ["Sum", "Mean", "Median", "P95"] : []),
                    ].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map((r) => (
                    <tr key={r.category}>
                      <td>{r.category}</td>
                      {[
                        r.events,
                        r.sessions,
                        ...(measure
                          ? [r.total, r.average, r.median, r.p95]
                          : []),
                      ].map((n, i) => (
                        <td key={i}>{fmt(n)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <p>
            {keyOf(schema)} · Updated {stamp} UTC · Last event{" "}
            {total.latest?.slice(0, 19).replace("T", " ")} UTC. Sessions can
            appear in multiple groups.
          </p>
        </>
      )}
    </>
  );
}
