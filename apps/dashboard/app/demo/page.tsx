"use client";
import { useEffect, useRef, useState } from "react";

type Point = {
  bucket: string;
  build: string;
  joins: number;
  tutorials: number;
  attacks: number;
  ordered: number;
};
type Data = {
  series: Point[];
  totals: { events: number; latest: string; received: string };
};
const pct = (x: number, n: number) =>
  n ? Number(((100 * x) / n).toFixed(1)) + "%" : "—";
const hour = (s: string) => new Date(s).toISOString().slice(11, 16);
function sum(rows: Point[]) {
  return rows.reduce(
    (a, p) => ({
      joins: a.joins + p.joins,
      tutorials: a.tutorials + p.tutorials,
      attacks: a.attacks + p.attacks,
      ordered: a.ordered + p.ordered,
    }),
    { joins: 0, tutorials: 0, attacks: 0, ordered: 0 },
  );
}

export default function Page() {
  const [hours, setHours] = useState(24),
    [dark, setDark] = useState(false);
  const [data, setData] = useState<Data>(),
    [status, setStatus] = useState("Connecting");
  const [now, setNow] = useState(0);
  const chart = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setData(undefined);
    setStatus("Connecting");
    let stopped = false,
      last = Date.now(),
      polling = false;
    const base = "/api?hours=" + hours;
    const stream = new EventSource(base + "&stream=1");
    function receive(d: Data, mode: string) {
      if (stopped) return;
      last = Date.now();
      setData(d);
      setStatus(mode);
      setNow(last);
    }
    stream.onmessage = (e) => receive(JSON.parse(e.data), "Connected");
    stream.addEventListener("pulse", () => {
      last = Date.now();
      setStatus("Connected");
    });
    stream.onerror = () => {
      last = 0;
      setStatus("Reconnecting");
    };
    const timer = setInterval(async () => {
      setNow(Date.now());
      if (Date.now() - last < 9000 || polling) return;
      polling = true;
      try {
        const r = await fetch(base);
        receive(await r.json(), "Polling");
      } catch {
        if (!stopped) setStatus("Offline");
      } finally {
        polling = false;
      }
    }, 2000);
    return () => {
      stopped = true;
      stream.close();
      clearInterval(timer);
    };
  }, [hours]);
  const rows = data?.series ?? [];
  const buckets = [...new Set(rows.map((p) => p.bucket))];
  const builds = [...new Set(rows.map((p) => p.build))].sort();
  const total = sum(rows);
  useEffect(() => {
    if (!chart.current || !data || !data.series.length) return;
    const el = chart.current;
    let disposed = false,
      cleanup = () => {};
    import("echarts").then((ec) => {
      if (disposed) return;
      const graph = ec.init(el, null, { renderer: "svg" });
      const axisLabel = { color: dark ? "#a5b1bf" : "#647386", fontSize: 11 };
      graph.setOption({
        animation: false,
        grid: { left: 34, right: 18, top: 18, bottom: 32 },
        tooltip: { trigger: "axis", renderMode: "richText" },
        xAxis: {
          type: "category",
          boundaryGap: false,
          data: buckets.map(hour),
          axisLabel: { ...axisLabel, hideOverlap: true },
          axisTick: { show: false },
          axisLine: { show: false },
        },
        yAxis: {
          type: "value",
          minInterval: 1,
          axisLabel,
          splitLine: {
            lineStyle: { color: dark ? "#34414c" : "#e7ebef", type: "dashed" },
          },
        },
        series: ["joins", "attacks"].map((key, i) => ({
          name: i ? "Successful attacks" : "Joins",
          type: "line",
          showSymbol: false,
          color: i ? "#0da58b" : "#7665ee",
          lineStyle: { width: 2.6 },
          areaStyle: {
            color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
              {
                offset: 0,
                color: i ? "rgba(16,184,153,.26)" : "rgba(117,98,239,.24)",
              },
              {
                offset: 1,
                color: i ? "rgba(16,184,153,0)" : "rgba(117,98,239,0)",
              },
            ]),
          },
          data: buckets.map(
            (t) =>
              sum(rows.filter((p) => p.bucket === t))[
                key as "joins" | "attacks"
              ],
          ),
        })),
      });
      const obs = new ResizeObserver(() => graph.resize());
      obs.observe(el);
      cleanup = () => {
        obs.disconnect();
        graph.dispose();
      };
    });
    return () => {
      disposed = true;
      cleanup();
    };
  }, [data, dark]);
  const age = data?.totals.latest
    ? Math.max(0, Math.floor((now - Date.parse(data.totals.latest)) / 60000))
    : null;
  return (
    <div className={dark ? "dark shell" : "shell"}>
      <header>
        <div>
          <strong>
            <svg width="31" height="31" viewBox="0 0 32 32" aria-hidden="true">
              <rect width="32" height="32" rx="9" fill="#6954ed" />
              <path
                d="M4 17h6l4-9 4 16 4-10 2 3h4"
                stroke="white"
                strokeWidth="2.5"
                fill="none"
                strokeLinejoin="round"
              />
            </svg>
            GamePulse
          </strong>
          <nav>
            <a href="#overview">Overview</a>
            <a href="#releases">Releases</a>
          </nav>
          <button onClick={() => setDark(!dark)}>
            {dark ? "☀ Light" : "☾ Dark"}
          </button>
        </div>
      </header>
      <main id="overview">
        <div className="line">
          <span className="tag">Test project</span> Onboarding
        </div>
        <div className="line title">
          <h1>First attack</h1>
          <select
            aria-label="Time range"
            value={hours}
            onChange={(e) => setHours(+e.target.value)}
          >
            {[1, 6, 24].map((n) => (
              <option key={n} value={n}>
                Last {n} hour{n === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </div>
        <div className="meta" role="status">
          {status} feed ·{" "}
          {age === null
            ? "Waiting for events"
            : (age > 5 ? "Stale · " : "") +
              "Last event " +
              age +
              " min ago"}{" "}
          · UTC
        </div>
        {!data ? (
          <p>
            {status === "Offline"
              ? "API unavailable. Retrying…"
              : "Loading sessions…"}
          </p>
        ) : !rows.length ? (
          <p>No sessions have reached the ten minute mark. Try a wider time range.</p>
        ) : (
          <>
            <section className="stats">
              {[
                ["Mature joins", total.joins],
                ["Successful sessions", total.attacks],
                ["10 min conversion", pct(total.attacks, total.joins)],
              ].map(([label, value]) => (
                <article key={label}>
                  <small>{label}</small>
                  <b>{value}</b>
                </article>
              ))}
            </section>
            <div className="panels">
              <section>
                <h2>Sessions by join time</h2>
                <small>
                  <i /> Joins　
                  <i className="green" /> First success
                </small>
                <div
                  ref={chart}
                  className="chart"
                  aria-label="Session counts, tabulated below"
                />
                <details>
                  <summary>View chart data</summary>
                  <table>
                    <thead>
                      <tr>
                        <th>Join time</th>
                        <th>Joins</th>
                        <th>Success</th>
                      </tr>
                    </thead>
                    <tbody>
                      {buckets.map((t) => {
                        const a = sum(rows.filter((p) => p.bucket === t));
                        return (
                          <tr key={t}>
                            <td>{hour(t)}</td>
                            <td>{a.joins}</td>
                            <td>{a.attacks}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </details>
              </section>
              <section>
                <h2>Tutorial path</h2>
                <small>Ordered steps within 10 minutes</small>
                {[
                  "Joined",
                  "Completed step 1",
                  "First success after step 1",
                ].map((s, i) => {
                  const n = [total.joins, total.tutorials, total.ordered][i];
                  return (
                    <div className="step" key={s}>
                      <div className="line">
                        {s}
                        <strong>
                          {n} · {pct(n, total.joins)}
                        </strong>
                      </div>
                      <div className="bar">
                        <div style={{ width: pct(n, total.joins) }} />
                      </div>
                    </div>
                  );
                })}
                <small>Overall conversion includes skips.</small>
              </section>
            </div>
            <section id="releases">
              <h2>Release comparison</h2>
              <table>
                <thead>
                  <tr>
                    <th>Build</th>
                    <th>Joins</th>
                    <th>Success</th>
                    <th>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {builds.map((b) => {
                    const a = sum(rows.filter((p) => p.build === b));
                    return (
                      <tr key={b}>
                        <td>{b}</td>
                        <td>{a.joins}</td>
                        <td>{a.attacks}</td>
                        <td>{pct(a.attacks, a.joins)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
            <p>
              Sessions younger than 10 minutes are excluded. Late events can
              revise these counts.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
