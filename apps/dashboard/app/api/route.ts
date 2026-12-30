import { createHash } from "node:crypto";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const hours = Number(q.get("hours"));
  if (![1, 6, 24].includes(hours)) return new Response(null, { status: 400 });
  async function snapshot() {
    const r = await fetch(process.env.CORE + "/v1/overview?hours=" + hours, {
      headers: { Authorization: "Bearer " + process.env.OWNER_KEY },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) throw Error("Upstream unavailable");
    return r.text();
  }
  if (!q.has("stream")) {
    try {
      return new Response(await snapshot(), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  let closed = false;
  const body = new ReadableStream({
    cancel() {
      closed = true;
    },
    async start(controller) {
      let cursor = req.headers.get("last-event-id");
      const encoder = new TextEncoder();
      try {
        while (!closed && !req.signal.aborted) {
          const data = await snapshot();
          const id = createHash("sha256").update(data).digest("hex");
          if (closed) break;
          controller.enqueue(
            encoder.encode(
              id === cursor
                ? "event: pulse\ndata: ok\n\n"
                : "id: " + id + "\ndata: " + data + "\n\n",
            ),
          );
          cursor = id;
          await new Promise((resolve) => setTimeout(resolve, 4000));
        }
      } finally {
        if (!closed) controller.close();
      }
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
