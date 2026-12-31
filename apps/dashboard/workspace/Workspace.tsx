"use client";
import { useEffect, useState, useCallback } from "react";
import { Review } from "./Review";
import { Signal } from "./Signal";
import { Login, Team, signout } from "./Team";
import {
  Schema,
  Query,
  keyOf,
  identifier,
  example,
  download,
  Row,
} from "./model";
import { Sandbox, templates } from "./sandbox";
import { Report } from "./Report";
import { Editor } from "./Editor";
import "./workspace.css";
import "./motion.css";

function Funnel({
  schemas,
  read,
}: {
  schemas: Schema[];
  read: (
    a: string,
    b: string,
    h: number,
    m: number,
  ) => Promise<{ started: number; converted: number }>;
}) {
  const city = ["session_started:1", "city_attack:1"].every((key) =>
    schemas.some((schema) => keyOf(schema) === key),
  );
  const [start, setStart] = useState(city ? "session_started:1" : keyOf(schemas[0])),
    [end, setEnd] = useState(city ? "city_attack:1" : keyOf(schemas[1])),
    [minutes, setMinutes] = useState(10),
    [hours, setHours] = useState(24);
  const [result, setResult] = useState<{
      started: number;
      converted: number;
    }>(),
    [error, setError] = useState(false);
  useEffect(() => {
    let stop = false;
    setResult(undefined);
    setError(false);
    const load = () => read(start, end, hours, minutes)
        .then((x) => {
          if (!stop) { setResult(x); setError(false); }
        })
        .catch(() => {
          if (!stop) setError(true);
        });
    if (start === end) return;
    load();
    const timer = setInterval(load, 15000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [start, end, hours, minutes, read]);
  const options = schemas.map((d) => (
    <option key={keyOf(d)} value={keyOf(d)}>
      {d.name} · v{d.version}
    </option>
  ));
  return (
    <section className="panel funnel">
      <h2>How many sessions reach the next step?</h2>
      <div className="filters">
        <label>
          Start event
          <select value={start} onChange={(e) => setStart(e.target.value)}>
            {options}
          </select>
        </label>
        <label>
          Goal event
          <select value={end} onChange={(e) => setEnd(e.target.value)}>
            {options}
          </select>
        </label>
        <label>
          Within
          <select value={minutes} onChange={(e) => setMinutes(+e.target.value)}>
            {[5, 10, 30].map((n) => (
              <option value={n} key={n}>
                {n} min
              </option>
            ))}
          </select>
        </label>
        <label>
          Lookback
          <select value={hours} onChange={(e) => setHours(+e.target.value)}>
            {[1, 6, 24, 168].map((n) => (
              <option value={n} key={n}>
                {n}h
              </option>
            ))}
          </select>
        </label>
      </div>
      {start === end ? (
        <p>Select two different events.</p>
      ) : error ? (
        <p role="alert">Could not calculate this funnel.</p>
      ) : result ? (
        <>
          {[start, end].map((k, i) => {
            const n = i ? result.converted : result.started;
            const pct = result.started ? (100 * n) / result.started : 0;
            return (
              <div className="stage" key={k}>
                <div className="flex">
                  <b>{k}</b>
                  <strong>
                    {n} · {result.started ? pct.toFixed(1) + "%" : "—"}
                  </strong>
                </div>
                <div className="track">
                  <div style={{ width: pct + "%" }} />
                </div>
              </div>
            );
          })}
        </>
      ) : (
        <p>Calculating…</p>
      )}
      <p>
        Each session starts at its earliest recorded start event. The goal must
        occur at or after the start within the selected window. Sessions too
        young to observe the full window are excluded.
      </p>
    </section>
  );
}

export function Workspace({ demo = false }: { demo?: boolean }) {
  const [box] = useState(() => (demo ? new Sandbox() : null));
  const [owner, setOwner] = useState(""),
    [secret, setSecret] = useState(""),
    [projects, setProjects] = useState<string[]>([]),
    [project, setProject] = useState(demo ? "arcade_lab" : ""),
    [slug, setSlug] = useState("");
  const [schemas, setSchemas] = useState<Schema[]>(demo ? templates : []),
    [selected, setSelected] = useState(demo ? "round_finished:1" : ""),
    [page, setPage] = useState("Explore"),
    [dark, setDark] = useState(false);
  const [edit, setEdit] = useState<Schema | null | undefined>(),
    [error, setError] = useState(""),
    [key, setKey] = useState(""),
    [revision, setRevision] = useState(0);
  const [analyst, setAnalyst] = useState(false);
  const active = schemas.find((s) => keyOf(s) === selected);
  const api = useCallback(
    async (path: string, method = "GET", data?: unknown, auth = owner) => {
      if (demo) throw Error("This project is offline.");
      const [route, params] = path.split("?");
      const r = await fetch(
        (route.endsWith("/ask") ? "/ask?path=" : "/control?path=") +
          encodeURIComponent(route) +
          (params ? "&" + params : ""),
        {
          method,
          headers: {
            Authorization: "Bearer " + auth,
            "X-GamePulse": "workspace",
            "Content-Type": "application/json",
            "X-Confirm-Delete": method === "DELETE" ? project : "",
          },
          body: data ? JSON.stringify(data) : undefined,
          cache: "no-store",
        },
      );
      if (!r.ok)
        throw Error(
          (
            {
              401: "Access denied. Check the local owner key.",
              409: "That project or version already exists, or a previous version is missing.",
              400: "Check field types, names and ranges.",
              429: "Project or schema limit reached.",
            } as Record<number, string>
          )[r.status] || "Service unavailable. Try again.",
        );
      const text = await r.text();
      return text ? JSON.parse(text) : null;
    },
    [owner, project, demo],
  );
  const read = useCallback(
    async (q: Query): Promise<Row[]> => {
      if (box) return box.report(q);
      return (
        await api(
          "/" +
            project +
            "/report?" +
            new URLSearchParams({
              ...q,
              version: String(q.version),
              hours: String(q.hours),
            }),
        )
      ).rows;
    },
    [api, project, box],
  );
  const readFunnel = useCallback(
    async (start: string, end: string, hours: number, minutes: number) =>
      box
        ? box.funnel(start, end, hours, minutes)
        : api(
            "/" +
              project +
              "/funnel?" +
              new URLSearchParams({
                start,
                end,
                hours: String(hours),
                minutes: String(minutes),
              }),
          ),
    [api, project, box],
  );
  const run = async (fn: () => Promise<void>) => {
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    }
  };
  const choose = async (p: string, auth = owner) => {
    const list: Schema[] = p
      ? await api("/" + p + "/schemas", "GET", undefined, auth)
      : [];
    setProject(p);
    setKey("");
    setSchemas(list);
    setSelected(list.length ? keyOf(list[0]) : "");
    setEdit(undefined);
    setPage(["city_live","city_studio"].includes(p) ? "Review" : list.length ? "Explore" : p ? "Schemas" : "Projects");
  };
  const save = async (d: Schema) => {
    if (
      schemas.some((s) => keyOf(s) === keyOf(d)) ||
      (d.version > 1 &&
        !schemas.some((s) => s.name === d.name && s.version === d.version - 1))
    )
      throw Error(
        "Start at version 1 and increment without gaps. Existing versions are immutable.",
      );
    if (box) {
      if (schemas.length >= 100)
        throw Error("This project is full. Reload to reset.");
      box.generate(d);
    } else await api("/" + project + "/schemas", "POST", d);
    setSchemas([...schemas, d]);
    setSelected(keyOf(d));
    setEdit(undefined);
    setPage("Explore");
  };
  const [activity, setActivity] = useState("");
  const title =
    page === "Explore"
      ? "Event explorer"
      : page === "Schemas"
        ? "Event schemas"
        : page === "Funnels"
          ? "Conversion funnels"
          : "Project settings";
  const logo = (
    <div className="brand">
      <svg width="33" height="33" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="10" fill="#7257ed" />
        <path
          d="M4 17h6l4-9 4 16 4-10 2 3h4"
          stroke="white"
          strokeWidth="2.6"
          fill="none"
          strokeLinejoin="round"
        />
      </svg>
      GamePulse
    </div>
  );
  const icon = [
    "M3 20h18M5 16V9m7 7V4m7 12v-5",
    "M3 5h18M6 11h12m-9 6h6",
    "M4 4h16v16H4zM4 10h16M10 10v10",
    "M4 8h16M4 16h16M9 5v6m6 2v6",
  ];
  if (!demo && !owner)
    return (
      <div className="gp signin">
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const list = await api("", "GET", undefined, secret);
              await choose(list.includes("city_live") ? "city_live" : list[0] || "", secret);
              setProjects(list);
              setOwner(secret);
              setSecret("");
            });
          }}
        >
          {logo}
          <h1>Open GamePulse</h1>
          <Login
            complete={async (token, isOwner) => {
              const list = await api("", "GET", undefined, token);
              if (!isOwner && !list.length)
                throw Error("No project invitations found.");
              await choose(list[0] || "", token);
              setProjects(list);
              setAnalyst(!isOwner);
              setOwner(token);
              setSecret("");
            }}
          />
          <p>
            Unlock local reports. Collection continues while this window is closed.
          </p>
          <label>
            Owner key
            <input
              type="password"
              required
              autoComplete="off"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary">Open workspace</button>
          <a href="/demo">View onboarding report</a>
        </form>
      </div>
    );
  if (!box && page === "Review") return <Review project={project} api={api} explore={()=>setPage("Explore")} />;
  return (
    <div className={"gp" + (dark ? " night" : "")}>
      <aside>
        {logo}
        <div className="project">
          {box ? (
            "Arcade Lab"
          ) : (
            <select
              aria-label="Current project"
              value={project}
              onChange={(e) => run(() => choose(e.target.value))}
            >
              {!project && <option value="">No projects</option>}
              {projects.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          )}
          <small>
            {box
              ? "Test project"
              : analyst
                ? "Analyst · Read only"
                : project === "city_live" ? "Owner · Live" : "Owner · Test"}
          </small>
        </div>
        <nav>
          {!box && ["city_live","city_studio"].includes(project) && <button onClick={()=>setPage("Review")}>Release review</button>}
          {[
            "Explore",
            "Funnels",
            "Schemas",
            ...(!box && !analyst ? ["Projects"] : []),
          ].map((p, i) => (
            <button
              key={p}
              aria-current={page === p ? "page" : undefined}
              disabled={!project && p !== "Projects"}
              onClick={() => {
                setPage(p);
                setEdit(undefined);
                setError("");
              }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  d={icon[i]}
                  stroke="currentColor"
                  fill="none"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {p}
            </button>
          ))}
        </nav>
        <footer>
          {box ? (
            <>
              <a
                href="https://github.com/ajiteshbankulaa/GamePulse"
                rel="noreferrer"
              >
                View on GitHub ↗
              </a>
              <p>Generated data only. Changes reset on reload.</p>
            </>
          ) : (
            <>
              <a href="/demo">Onboarding report</a>
              <button onClick={() => run(() => signout(owner))}>
                Sign out
              </button>
            </>
          )}
        </footer>
      </aside>
      <main>
        <div className="mast">
          <Signal activity={page + selected + activity} />
          <div className="flex top">
            <span className="pill">
              {box ? "Test project" : project === "city_live" ? "Live project" : "Test project"}
            </span>
            <button onClick={() => setDark((v) => !v)}>
              {dark ? "☀ Light" : "☾ Dark"}
            </button>
          </div>
          <div className="flex heading">
            <h1>{title}</h1>
            {!analyst && page === "Schemas" && edit === undefined && (
              <button className="primary" onClick={() => setEdit(null)}>
                + New event
              </button>
            )}
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        {key && (
          <section className="panel">
            <h2>Copy your write key now</h2>
            <p>
              Shown once. Store it server-side. Do not share it in chat or
              commit it.
            </p>
            <code>{key}</code>
            <button onClick={() => setKey("")}>Dismiss</button>
          </section>
        )}
        {page === "Projects" && !analyst && (
          <>
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  if (!identifier(slug))
                    throw Error(
                      "Use a lowercase project name with underscores.",
                    );
                  const created = await api("/" + slug + "/keys", "POST");
                  setProjects([...projects, slug]);
                  setProject(slug);
                  setSchemas([]);
                  setSelected("");
                  setKey(created.key);
                  setSlug("");
                  setPage("Schemas");
                });
              }}
            >
              <h2>Create a project</h2>
              <p>
                Each project has separate schemas, events and a write-only key.
                Only city_live accepts live events. Other projects accept test events.
              </p>
              <label>
                Project name
                <input
                  value={slug}
                  placeholder="arcade_lab"
                  required
                  onChange={(e) => setSlug(e.target.value)}
                />
              </label>
              <button className="primary">Create project</button>
            </form>
            {project && (
              <section className="panel">
                <h2>{project}</h2>
                <p>
                  POST JSON batches to your configured /v1/batches endpoint with
                  a bearer write key.
                </p>
                <div className="actions">
                  <button
                    onClick={() =>
                      run(async () => {
                        if (
                          confirm(
                            "Invalidate this project's existing write key?",
                          )
                        )
                          setKey(
                            (
                              await api(
                                "/" + project + "/keys?rotate=true",
                                "POST",
                              )
                            ).key,
                          );
                      })
                    }
                  >
                    Rotate key
                  </button>
                  <button
                    onClick={() =>
                      run(async () => {
                        if (
                          prompt(
                            "Permanently delete the project's local events and definitions. Type " +
                              project +
                              " to confirm.",
                          ) !== project
                        )
                          return;
                        await api("/" + project, "DELETE");
                        const next = projects.filter((x) => x !== project);
                        setProjects(next);
                        await choose(next[0] || "");
                      })
                    }
                  >
                    Delete project
                  </button>
                </div>
              </section>
            )}
          </>
        )}
        {!demo && !analyst && page === "Projects" && project && (
          <Team key={project} project={project} api={api} />
        )}
        {page === "Schemas" &&
          (edit !== undefined ? (
            <Editor
              initial={edit || undefined}
              save={save}
              cancel={() => setEdit(undefined)}
            />
          ) : (
            <>
              <p>
                {box
                  ? "Register an event to generate 240 sample records in this tab."
                  : analyst
                    ? "Read-only event definitions for this project."
                    : "Register an event before sending it. Download a matching batch to try the API."}
              </p>
              {!schemas.length && (
                <section className="panel">
                  No schemas yet. Choose New event to build a schema or import
                  JSON.
                </section>
              )}
              {schemas.map((s) => (
                <section className="panel schema" key={keyOf(s)}>
                  <h2>
                    {s.name} <small>v{s.version}</small>
                  </h2>
                  <div className="chips">
                    {Object.entries(s.properties).map(([k, f]) => (
                      <span key={k}>
                        {k} · {f.type}
                      </span>
                    ))}
                  </div>
                  <div className="actions">
                    <button
                      onClick={() => {
                        setSelected(keyOf(s));
                        setPage("Explore");
                      }}
                    >
                      Explore
                    </button>
                    <button
                      onClick={() =>
                        download(s.name + ".json", JSON.stringify(s, null, 2))
                      }
                    >
                      Schema JSON
                    </button>
                    <button
                      onClick={() =>
                        download(
                          s.name + ".batch.json",
                          JSON.stringify(example(s), null, 2),
                        )
                      }
                    >
                      Sample batch
                    </button>
                    <button
                      disabled={analyst}
                      onClick={() =>
                        setEdit({
                          ...s,
                          version:
                            Math.max(
                              ...schemas
                                .filter((d) => d.name === s.name)
                                .map((d) => d.version),
                            ) + 1,
                        })
                      }
                    >
                      New version
                    </button>
                  </div>
                </section>
              ))}
            </>
          ))}
        {page === "Funnels" &&
          (schemas.length > 1 ? (
            <Funnel key={project} schemas={schemas} read={readFunnel} />
          ) : (
            <p>Register two event schemas to compare steps.</p>
          ))}
        {page === "Explore" &&
          (active ? (
            <>
              <div className="flex eventSelect">
                <label>
                  Event
                  <select
                    value={selected}
                    onChange={(e) => setSelected(e.target.value)}
                  >
                    {schemas.map((s) => (
                      <option value={keyOf(s)} key={keyOf(s)}>
                        {s.name} · v{s.version}
                      </option>
                    ))}
                  </select>
                </label>
                {box && (
                  <button
                    className="primary"
                    disabled={(box.events.get(selected)?.length || 0) >= 5000}
                    onClick={() => {
                      box.generate(active);
                      setRevision((v) => v + 1);
                    }}
                  >
                    + Generate samples
                  </button>
                )}
              </div>
              <Report
                key={project + selected}
                schema={active}
                read={read}
                dark={dark}
                sandbox={demo}
                revision={revision}
                onActivity={setActivity}
              />
            </>
          ) : (
            <p>Register an event in Schemas to begin.</p>
          ))}
      </main>
    </div>
  );
}
