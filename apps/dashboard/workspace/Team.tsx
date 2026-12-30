import { useEffect, useState } from "react";

async function request(action = "", challenge = "", session = "") {
  const r = await fetch("/login?action=" + action, {
    method: action ? "POST" : "GET",
    cache: "no-store",
    headers: {
      "X-GamePulse": "workspace",
      "X-Challenge": challenge,
      Authorization: "Bearer " + session,
    },
  });
  if (!r.ok)
    throw Error(
      r.status === 403
        ? "Access denied. Ask the project owner to invite your GitHub account."
        : "Sign-in expired or unavailable. Try again.",
    );
  return action === "logout" ? null : r.json();
}
export async function signout(session: string) {
  if (session.startsWith("gps_")) await request("logout", "", session);
  location.reload();
}

export function Login({
  complete,
}: {
  complete: (token: string, owner: boolean) => Promise<void>;
}) {
  const [enabled, setEnabled] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const [device, setDevice] = useState<{
    challenge: string;
    interval: number;
    code: string;
  }>();
  useEffect(() => {
    request()
      .then((x) => setEnabled(x.enabled))
      .catch(() => setEnabled(false));
  }, []);
  useEffect(() => {
    if (!device) return;
    let stopped = false;
    const timer = setTimeout(async () => {
      try {
        const response = await request("poll", device.challenge);
        if (stopped) return;
        if (response.session) await complete(response.session, response.owner);
        else setDevice({ ...device, interval: response.interval });
      } catch (e) {
        if (!stopped) {
          setDevice(undefined);
          setError((e as Error).message);
        }
      }
    }, device.interval * 1000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [device]);
  if (!enabled) return null;
  return (
    <>
      {device ? (
        <>
          <p>Enter this code only on GitHub, for a login you started.</p>
          <code>{device.code}</code>
          <a
            href="https://github.com/login/device"
            target="_blank"
            rel="noreferrer"
          >
            Continue on GitHub ↗
          </a>
          <button type="button" onClick={() => setDevice(undefined)}>
            Cancel sign-in
          </button>
        </>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={async () => {
            setPending(true);
            setError("");
            try {
              setDevice(await request("start"));
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setPending(false);
            }
          }}
        >
          Sign in with GitHub
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export function Team({
  project,
  api,
}: {
  project: string;
  api: (path: string, method?: string) => Promise<any>;
}) {
  const [account, setAccount] = useState(""),
    [error, setError] = useState(""),
    [members, setMembers] = useState<string[]>([]);
  const [health, setHealth] = useState<{
    pending: number;
    oldest_pending_seconds: number;
    bytes_day: number;
    conflicting_ids: number;
  }>();
  const path = "/" + project + "/analysts";
  useEffect(() => {
    let stopped = false;
    const load = async () => {
      try {
        const [list, summary] = await Promise.all([
          api(path),
          api("/" + project + "/health"),
        ]);
        if (!stopped) {
          setMembers(list);
          setHealth(summary);
        }
      } catch {
        if (!stopped) setError("Project status unavailable.");
      }
    };
    load();
    const timer = setInterval(load, 15000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [project, api, path]);
  async function change(id: string, revoke = false) {
    setError("");
    if (!/^[1-9][0-9]{0,17}$/.test(id)) {
      setError("Enter a numeric GitHub account ID.");
      return;
    }
    try {
      await api(path + "?account=" + id + "&revoke=" + revoke, "POST");
      setMembers(await api(path));
      setAccount("");
    } catch {
      setError("Could not update access.");
    }
  }
  return (
    <>
      <section className="panel">
        <h2>Read-only analysts</h2>
        <p>
          Use a verified numeric GitHub account ID. Invited analysts can view
          schemas and reports and export aggregates. GitHub sign-in must be
          configured on the server.
        </p>
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            change(account);
          }}
        >
          <label>
            GitHub account ID
            <input
              inputMode="numeric"
              value={account}
              required
              onChange={(e) => setAccount(e.target.value)}
            />
          </label>
          <button>Grant read access</button>
        </form>
        {members.map((id) => (
          <div className="flex" key={id}>
            <span>GitHub #{id}</span>
            <button onClick={() => change(id, true)}>Revoke</button>
          </div>
        ))}
        {error && <p role="alert">{error}</p>}
      </section>
      {health && (
        <section className="panel">
          <h2>Ingestion health</h2>
          <p>
            {health.pending} pending · oldest {health.oldest_pending_seconds}s ·{" "}
            {health.bytes_day.toLocaleString()} bytes accepted in 24h ·{" "}
            {health.conflicting_ids} conflicting event IDs
          </p>
        </section>
      )}
    </>
  );
}
