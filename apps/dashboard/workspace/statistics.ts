import type { Group } from "./Review";

export function wilson(h: number, n: number) {
  if (!n) return null;
  const z = 1.96,
    p = h / n,
    d = 1 + (z * z) / n,
    c = (p + (z * z) / (2 * n)) / d,
    w = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - w), Math.min(1, c + w)];
}

// Newcombe's unpaired score interval, B minus A.
export function difference(
  a: { h: number; n: number },
  b: { h: number; n: number },
) {
  const left = wilson(a.h, a.n),
    right = wilson(b.h, b.n);
  if (!left || !right) return null;
  const x = a.h / a.n,
    y = b.h / b.n,
    delta = y - x;
  return [
    delta,
    delta - Math.hypot(y - right[0], left[1] - x),
    delta + Math.hypot(right[1] - y, x - left[0]),
  ];
}

const total = (rows: Group[], get: (r: Group) => number) =>
  rows.reduce((sum, r) => sum + get(r), 0);
const count = (rows: Group[]) => total(rows, (r) => r.n);
const misses = (rows: Group[]) => total(rows, (r) => r.n - r.d7!);
export const segments = ["none", "one", "repeat"];
function fit(rows: Group[]) {
  const base = misses(rows) / count(rows);
  // Shrink small segments toward the training population with 30 pseudo-observations.
  return segments.map((path) => {
    const group = rows.filter((r) => r.path === path),
      n = count(group);
    return { path, n, base, risk: (misses(group) + 30 * base) / (n + 30) };
  });
}

export function forecast(rows: Group[]) {
  const finished = rows.filter((r) => segments.includes(r.path));
  const mature = finished.filter((r) => r.observed > r.day + 7 && r.d7 != null);
  const days = [...new Set(mature.map((r) => r.day))].sort((a, b) => a - b);
  if (days.length < 7 || count(mature) < 100) return null;
  const model = fit(mature);
  const pending = finished.filter((r) => r.observed <= r.day + 7);
  const groups = model.map((m) => ({
    ...m,
    pending: count(pending.filter((r) => r.path === m.path)),
  }));
  // Hold out seven observed dates and leave a full label maturity gap.
  const cutoff = days[days.length - 7];
  const train = mature.filter((r) => r.day + 7 < cutoff),
    test = mature.filter((r) => r.day >= cutoff);
  if (
    count(train) < 100 ||
    count(test) < 100 ||
    new Set(train.map((r) => r.day)).size < 7
  )
    return { groups, score: null };
  const fitted = fit(train);
  const score = (baseline: boolean) =>
    total(test, (r) => {
      const m = fitted.find((g) => g.path === r.path)!;
      const p = baseline ? m.base : m.risk;
      return r.d7! * p * p + (r.n - r.d7!) * (1 - p) ** 2;
    }) / count(test);
  return {
    groups,
    score: { model: score(false), base: score(true), n: count(test), cutoff },
  };
}

function median(values: number[]) {
  const v = [...values].sort((a, b) => a - b),
    i = Math.floor(v.length / 2);
  return (v[i] + v[Math.floor((v.length - 1) / 2)]) / 2;
}
export function anomalies(rows: Group[]) {
  const daily = new Map<number, { hits: number; n: number }>();
  for (const r of rows) {
    if (r.observed <= r.day + 1 || r.d1 == null) continue;
    const d = daily.get(r.day) || { hits: 0, n: 0 };
    d.hits += r.d1;
    d.n += r.n;
    daily.set(r.day, d);
  }
  const dates = [...daily]
    .filter(([, v]) => v.n >= 50)
    .sort(([a], [b]) => a - b);
  return dates
    .slice(7)
    .map(([day, { hits, n }], i) => {
      const past = dates
        .slice(Math.max(0, i - 7), i + 7)
        .map(([, v]) => v.hits / v.n);
      const center = median(past),
        mad = median(past.map((p) => Math.abs(p - center)));
      const scale = Math.max(
        1.4826 * mad,
        Math.sqrt((center * (1 - center)) / n),
        0.01,
      );
      const rate = hits / n,
        z = (rate - center) / scale;
      return { day, n, rate, center, z, flag: Math.abs(z) >= 3.5 };
    })
    .reverse();
}
