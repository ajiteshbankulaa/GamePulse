import { Schema, Query, Row, keyOf, numeric, labels } from "./model";

type Sample = {
  at: number;
  session: number;
  props: Record<string, string | number | boolean>;
};
const zones = {
  type: "enum",
  values: ["harbor", "summit", "gardens", "vault"],
} as const;
export const templates: Schema[] = [
  {
    name: "round_started",
    version: 1,
    properties: { zone: { type: zones.type, values: [...zones.values] } },
  },
  {
    name: "round_finished",
    version: 1,
    properties: {
      zone: { type: zones.type, values: [...zones.values] },
      score: { type: "integer", min: 0, max: 1000 },
      won: { type: "boolean" },
    },
  },
  {
    name: "item_crafted",
    version: 1,
    properties: {
      rarity: { type: "enum", values: ["common", "rare", "epic"] },
      cost: { type: "integer", min: 1, max: 250 },
    },
  },
];
export class Sandbox {
  events = new Map<string, Sample[]>();
  constructor() {
    templates.forEach((s, i) => this.generate(s, [1680, 1200, 710][i]));
  }
  generate(d: Schema, count = 240) {
    const rows = this.events.get(keyOf(d)) || [];
    let seed = 117 + rows.length;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < count; j++) {
      const session = rows.length;
      const hour = (session * 17) % 24;
      const delay = (hour + ((session * 137) % 997) / 997) * 3600000;
      const at =
        Date.now() -
        delay * (0.68 + (0.32 * ((session * 43) % 997)) / 997) -
        (d.name === "round_started" ? 180000 : 0);
      const props: Sample["props"] = {};
      for (const [k, f] of Object.entries(d.properties)) {
        if (numeric(f)) {
          const num = f.min! + rand() * (f.max! - f.min!);
          props[k] = f.type === "integer" ? Math.round(num) : +num.toFixed(2);
        } else
          props[k] =
            f.type === "boolean"
              ? rand() < 0.65
              : labels(f)[Math.floor(rand() * labels(f).length)];
      }
      rows.push({ at, session, props });
    }
    this.events.set(keyOf(d), rows);
  }
  report(q: Query) {
    const rows = (this.events.get(keyOf(q)) || []).filter(
      (e) =>
        Date.now() - e.at <= q.hours * 3600000 &&
        (!q.filter || String(e.props[q.filter]) === q.value),
    );
    const data: Row[] = [];
    function add(
      items: Sample[],
      category: string | null = null,
      bucket: string | null = null,
    ) {
      const values = q.measure
        ? items.map((x) => Number(x.props[q.measure])).sort((a, b) => a - b)
        : [];
      const total = values.length ? values.reduce((a, b) => a + b, 0) : null;
      function percentile(p: number) {
        if (!values.length) return null;
        const pos = (values.length - 1) * p,
          base = Math.floor(pos);
        return (
          values[base] + (values[Math.ceil(pos)] - values[base]) * (pos - base)
        );
      }
      data.push({
        category,
        bucket,
        events: items.length,
        sessions: new Set(items.map((e) => e.session)).size,
        latest: items.length
          ? new Date(Math.max(...items.map((e) => e.at))).toISOString()
          : null,
        total,
        average: total === null ? null : total / items.length,
        median: percentile(0.5),
        p95: percentile(0.95),
      });
    }
    add(rows);
    const step =
      (q.hours === 1 ? 5 : q.hours === 6 ? 15 : q.hours === 24 ? 60 : 360) *
      60000;
    const buckets = new Map<number, Sample[]>(),
      groups = new Map<string, Sample[]>();
    for (const e of rows) {
      const bucket = Math.floor(e.at / step) * step;
      const key = q.dimension ? String(e.props[q.dimension]) : "all";
      if (!buckets.has(bucket)) buckets.set(bucket, []);
      if (!groups.has(key)) groups.set(key, []);
      buckets.get(bucket)!.push(e);
      groups.get(key)!.push(e);
    }
    for (const [t, items] of [...buckets].sort(([a], [b]) => a - b))
      add(items, null, new Date(t).toISOString());
    for (const [g, items] of groups) add(items, g);
    return data;
  }
  funnel(start: string, end: string, hours: number, minutes: number) {
    const ends = new Map(this.events.get(end)?.map((e) => [e.session, e.at]));
    const now = Date.now(),
      window = minutes * 60000;
    const rows = (this.events.get(start) || []).filter(
      (e) => now - e.at >= window && now - e.at <= hours * 3600000,
    );
    return {
      started: rows.length,
      converted: rows.filter((e) => {
        const t = ends.get(e.session);
        return t !== undefined && t >= e.at && t - e.at <= window;
      }).length,
    };
  }
}
