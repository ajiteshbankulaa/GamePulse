import { sample } from "../preview/sample";

const reject = (status: number) => new Response(null, { status });
export async function POST(req: Request) {
  if (
    req.headers.get("x-gamepulse") !== "workspace" ||
    !["same-origin", "none", null].includes(req.headers.get("sec-fetch-site"))
  )
    return reject(403);
  const path = new URL(req.url).searchParams.get("path") || "";
  const input = await req.text();
  if (input.length > 2048) return reject(413);
  const body = await Promise.resolve()
    .then(() => JSON.parse(input))
    .catch(() => null);
  if (typeof body?.question !== "string" || body.question.length > 320)
    return reject(400);
  try {
    let rows, notes;
    if (!path && body.preview === true) {
      rows = (await sample()).rows;
      notes = [];
    } else {
      const auth = req.headers.get("authorization") || "";
      if (
        !/^\/[a-z][a-z0-9_]{0,39}\/ask$/.test(path) ||
        !auth.startsWith("Bearer ")
      )
        return reject(401);
      const base =
        process.env.CORE + "/v1/workspace/" + path.split("/")[1] + "/";
      const [cohorts, settings] = await Promise.all(
        ["cohorts", "settings"].map((name) =>
          fetch(base + name, {
            headers: { Authorization: auth },
            redirect: "error",
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
          }),
        ),
      );
      if (!cohorts.ok || !settings.ok)
        return reject(!cohorts.ok ? cohorts.status : settings.status);
      rows = (await cohorts.json()).rows;
      notes = (await settings.json()).notes;
    }
    const upstream = await fetch("http://analyst:8081/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: body.question, rows, notes }),
      signal: AbortSignal.timeout(150000),
      cache: "no-store",
    });
    if (!upstream.ok) return reject(upstream.status);
    return Response.json(await upstream.json(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return reject(503);
  }
}
