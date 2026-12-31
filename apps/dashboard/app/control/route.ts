const allowed =
  /^(?:\/[a-z][a-z0-9_]{0,39}(?:\/(?:settings|cohorts|schemas|keys|report|funnel|analysts|health))?)?$/;
async function proxy(req: Request) {
  const u = new URL(req.url);
  const path = u.searchParams.get("path") ?? "";
  u.searchParams.delete("path");
  if (!allowed.test(path) || req.headers.get("x-gamepulse") !== "workspace")
    return new Response(null, { status: 400 });
  if (
    req.headers.get("sec-fetch-site") &&
    req.headers.get("sec-fetch-site") !== "same-origin"
  )
    return new Response(null, { status: 403 });
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return new Response(null, { status: 401 });
  const body = req.method === "POST" ? await req.text() : undefined;
  if (body && body.length > 16384) return new Response(null, { status: 413 });
  try {
    const r = await fetch(
      process.env.CORE +
        "/v1/workspace" +
        path +
        "?" +
        u.searchParams.toString(),
      {
        method: req.method,
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization: auth,
          "Content-Type": "application/json",
          "X-Confirm-Delete": req.headers.get("x-confirm-delete") || "",
        },
      },
    );
    return new Response(r.ok ? await r.text() : null, {
      status: r.status,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/json",
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
export { proxy as GET, proxy as POST, proxy as DELETE };
