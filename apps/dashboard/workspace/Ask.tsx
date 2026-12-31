import { useState } from "react";

type Reply = {
  answer: string;
  generated: boolean;
  computed?:boolean;
  retrieval: string;
  sources: { source: string; text: string }[];
  report: null | {
    version: string;
    start: string;
    end: string;
    players: number;
    dates: number;
    scores: number[];
    calibration: { n: number; predicted: number; actual: number }[];
  };
  trends: {
    day: string;
    metric: string;
    n: number;
    value: number;
    baseline: number;
    ewma: number;
    score: number;
    flagged: boolean;
  }[];
};
const prompts = [
  "Compare D7 retention across builds",
  "How is churn measured?",
  "Which economy changes were unusual?",
  "How are repeat sessions counted?",
];
const percent = (x: number) => (x * 100).toFixed(1) + "%";
export function Ask({
  diagnostics,
  run,
}: {
  diagnostics: boolean;
  run: (q: string) => Promise<unknown>;
}) {
  const [question, set] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(false),
    [result, show] = useState<Reply>();
  const [metric, choose] = useState("earned");
  async function submit(q: string) {
    wait(true);
    warn(false);
    show(undefined);
    try {
      show((await run(q)) as Reply);
    } catch {
      warn(true);
    } finally {
      wait(false);
    }
  }
  const report = result?.report;
  return (
    <div className="ask">
      {diagnostics ? (
        <>
          <p>
            Test whether the first day return rate adds information to first
            session attack history. Each evaluation date uses only earlier
            mature cohorts.
          </p>
          <button
            className="download"
            disabled={busy}
            onClick={() => submit("")}
          >
            Run backtest
          </button>
        </>
      ) : (
        <>
          <p>
            Search release notes, metric definitions and aggregate results.
            Include a build number to narrow the search.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim() && !busy) submit(question.trim());
            }}
          >
            <label>
              Question
              <input
                maxLength={320}
                value={question}
                placeholder="How did day seven retention change?"
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <button className="download" disabled={busy || !question.trim()}>
              Ask
            </button>
          </form>
          <div className="suggest">
            {prompts.map((p) => (
              <button
                key={p}
                disabled={busy}
                onClick={() => {
                  set(p);
                  submit(p);
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </>
      )}
      {busy && (
        <p role="status">
          Analyzing local history. The first request may take a minute.
        </p>
      )}
      {error && (
        <p role="alert">
          The local analyst is busy or offline. Check the AI profile and try
          again.
        </p>
      )}
      {result && !diagnostics && (
        <article aria-live="polite">
          <h2>
            {result.generated ? "Local model response" : result.computed ? "Calculated from cohorts" : "Search results"}
          </h2>
          <p>{result.answer}</p>
          <div className="tableTitle">
            <h2>Evidence</h2>
            <span>
              {result.retrieval === "hybrid"
                ? "Vector and keyword search"
                : result.retrieval}
            </span>
          </div>
          {result.sources.map((s, i) => (
            <div className="citation" key={i}>
              <strong>
                [{i + 1}] {s.source}
              </strong>
              <span>{s.text}</span>
            </div>
          ))}
          <p>
            Verify the cited figures. Observational changes alone cannot
            establish cause.
          </p>
        </article>
      )}
      {result && diagnostics && (
        <>
          {report ? (
            <>
              <div className="tableTitle">
                <h2>Walk forward evaluation</h2>
                <span>{report.version}</span>
              </div>
              <p>
                {report.start} to {report.end} UTC across {report.dates} entry
                dates and {report.players.toLocaleString()} players. Lower
                scores are better.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Forecast</th>
                    <th>Brier score</th>
                  </tr>
                </thead>
                <tbody>
                  {report.scores.map((score, i) => (
                    <tr key={i}>
                      <td>
                        {
                          [
                            "Overall rate",
                            "Attack history",
                            "Attack history with D1 cohort rate",
                          ][i]
                        }
                      </td>
                      <td>{score.toFixed(6)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="tableTitle">
                <h2>Calibration of day two forecasts</h2>
              </div>
              <p>
                Players grouped by estimated risk of missing day seven. Bands
                below 30 players are hidden.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Players</th>
                    <th>Predicted absence</th>
                    <th>Observed</th>
                  </tr>
                </thead>
                <tbody>
                  {report.calibration.map((r, i) => (
                    <tr key={i}>
                      <td>{r.n}</td>
                      <td>{percent(r.predicted)}</td>
                      <td>{percent(r.actual)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <p>More mature cohorts are needed to evaluate forecasts.</p>
          )}
          <div className="tableTitle">
            <h2>First session economy</h2>
            <select
              aria-label="Economy trend"
              value={metric}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="earned">Coins earned per exit</option>
              <option value="spent">Coins spent per exit</option>
              <option value="buyers">Upgrade buyer fraction</option>
            </select>
          </div>
          <p>
            Recent dates with 30 measured exits and seven prior qualifying
            dates. The smoothed trend gives 30% weight to the latest value.
          </p>
          {!result.trends.length ? (
            <p>Waiting for more measured exits.</p>
          ) : (
            <div className="scrollTable">
              <table>
                <thead>
                  <tr>
                    {[
                      "Entry date",
                      "Exits",
                      "Value",
                      "Prior median",
                      "Smoothed",
                      "Score",
                      "Review",
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.trends
                    .filter((r) => r.metric === metric)
                    .map((r) => (
                      <tr key={r.day}>
                        <td>{r.day}</td>
                        <td>{r.n}</td>
                        <td>{r.value}</td>
                        <td>{r.baseline}</td>
                        <td>{r.ewma}</td>
                        <td>{r.score}</td>
                        <td>{r.flagged ? "Investigate" : "Typical"}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
