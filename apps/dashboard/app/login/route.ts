async function handle(req: Request) {
  const action = new URL(req.url).searchParams.get("action") || "";
  if (
    req.headers.get("x-gamepulse") !== "workspace" ||
    (req.headers.has("sec-fetch-site") &&
      req.headers.get("sec-fetch-site") !== "same-origin") ||
    !(req.method === "GET"
      ? action === ""
      : ["start", "poll", "logout"].includes(action))
  )
    return new Response(null, { status: 403 });
  try {
    const r = await fetch(
      process.env.CORE + "/v1/login" + (action ? "/" + action : ""),
      {
        method: req.method,
        cache: "no-store",
        signal: AbortSignal.timeout(14000),
        headers: {
          "X-Challenge": req.headers.get("x-challenge") || "",
          Authorization: req.headers.get("authorization") || "",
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
export { handle as GET, handle as POST };
