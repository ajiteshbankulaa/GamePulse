export type Field = {
  type: "enum" | "boolean" | "integer" | "number";
  values?: string[];
  min?: number;
  max?: number;
};
export type Schema = {
  name: string;
  version: number;
  properties: Record<string, Field>;
};
export type Query = {
  name: string;
  version: number;
  hours: number;
  dimension: string;
  measure: string;
  filter: string;
  value: string;
};
export type Row = {
  category: string | null;
  bucket: string | null;
  events: number;
  sessions: number;
  latest: string | null;
  total: number | null;
  average: number | null;
  median: number | null;
  p95: number | null;
};
export const keyOf = (d: Pick<Schema, "name" | "version">) =>
  d.name + ":" + d.version;
export const numeric = (f: Field) =>
  f.type === "integer" || f.type === "number";
export const labels = (f: Field) =>
  f.type === "boolean" ? ["true", "false"] : f.values || [];
export const identifier = (s: string) =>
  typeof s === "string" &&
  /^[a-z][a-z0-9_]{0,39}$/.test(s) &&
  !/(username|user_id|userid|player_id|account_id|email|chat|password|fingerprint|latitude|longitude|ip_address|^constructor$|^prototype$)/.test(
    s,
  );
export function valid(d: Schema) {
  if (
    !d ||
    !identifier(d.name) ||
    !Number.isInteger(d.version) ||
    d.version < 1 ||
    d.version > 100 ||
    !d.properties ||
    typeof d.properties !== "object" ||
    Array.isArray(d.properties) ||
    Object.keys(d).length !== 3
  )
    return false;
  const fields = Object.entries(d.properties);
  return (
    fields.length <= 16 &&
    fields.every(([k, f]) => {
      if (!identifier(k) || !f) return false;
      const size = Object.keys(f).length;
      if (f.type === "boolean") return size === 1;
      if (f.type === "enum")
        return (
          size === 2 &&
          Array.isArray(f.values) &&
          f.values.length > 0 &&
          f.values.length <= 24 &&
          f.values.every(identifier) &&
          new Set(f.values).size === f.values.length
        );
      return (
        size === 3 &&
        numeric(f) &&
        [f.min, f.max].every(
          (x) =>
            typeof x === "number" &&
            Math.abs(x) <= 1e9 &&
            (f.type === "number" || Number.isInteger(x)),
        ) &&
        f.min! <= f.max!
      );
    })
  );
}
export function example(d: Schema) {
  return {
    schema_version: 1,
    batch_id: crypto.randomUUID(),
    sent_at: new Date().toISOString(),
    environment: "test",
    server_session_id: crypto.randomUUID(),
    game_build: "v1.0",
    events: [
      {
        name: d.name,
        version: d.version,
        session_id: crypto.randomUUID(),
        event_id: crypto.randomUUID(),
        sequence: 1,
        occurred_at: new Date().toISOString(),
        properties: Object.fromEntries(
          Object.entries(d.properties).map(([k, f]) => [
            k,
            numeric(f) ? f.min : f.type === "boolean" ? true : labels(f)[0],
          ]),
        ),
      },
    ],
  };
}
export function download(name: string, body: string) {
  const url = URL.createObjectURL(
    new Blob([body], {
      type: name.endsWith(".csv") ? "text/csv" : "application/json",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
