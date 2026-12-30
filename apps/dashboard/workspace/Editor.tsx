import { useState } from "react";
import { Schema, Field, valid, identifier, numeric } from "./model";
type FieldRow = { key: string; field: Field };
const preset: Schema = {
  name: "quest_completed",
  version: 1,
  properties: {
    difficulty: { type: "enum", values: ["easy", "normal", "hard"] },
    duration_s: { type: "number", min: 0, max: 3600 },
    bonus: { type: "boolean" },
  },
};
function list(d: Schema) {
  return Object.entries(d.properties).map(([key, field]) => ({ key, field }));
}
export function Editor({
  save,
  cancel,
  initial = preset,
}: {
  save: (d: Schema) => Promise<void>;
  cancel: () => void;
  initial?: Schema;
}) {
  const [name, setName] = useState(initial.name),
    [version, setVersion] = useState(initial.version),
    [fields, setFields] = useState<FieldRow[]>(list(initial));
  const [raw, setRaw] = useState(""),
    [importing, setImporting] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  function definition() {
    return {
      name,
      version,
      properties: Object.fromEntries(fields.map((r) => [r.key, r.field])),
    };
  }
  function update(i: number, r: FieldRow) {
    setFields(fields.map((old, j) => (j === i ? r : old)));
  }
  function parse() {
    const d = JSON.parse(raw);
    if (!valid(d))
      throw Error("Check the name, version and required property types.");
    return d as Schema;
  }
  function toggle() {
    setError("");
    try {
      if (importing) {
        const d = parse();
        setName(d.name);
        setVersion(d.version);
        setFields(list(d));
      } else setRaw(JSON.stringify(definition(), null, 2));
      setImporting(!importing);
    } catch {
      setError("Enter one valid schema object before switching to the form.");
    }
  }
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const d = importing ? parse() : definition();
      if (
        !valid(d) ||
        (!importing && fields.length !== Object.keys(d.properties).length)
      )
        throw Error(
          "Use distinct lowercase names, bounded numbers and unique enum choices. Avoid personal identifiers.",
        );
      await save(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save schema.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel editor">
      <div className="flex">
        <h2>New event schema</h2>
        <button onClick={toggle}>
          {importing ? "Use form" : "Import JSON"}
        </button>
      </div>
      <p>
        Each property is required. Use lowercase names with underscores. Never
        include player identifiers or chat.
      </p>
      {importing ? (
        <>
          <label>
            Schema JSON
            <textarea
              rows={16}
              maxLength={16384}
              spellCheck={false}
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
            />
          </label>
          <input
            aria-label="Load JSON file"
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file && file.size <= 16384) setRaw(await file.text());
              else setError("Choose a file up to 16 KiB.");
            }}
          />
        </>
      ) : (
        <>
          <div className="formrow">
            <label>
              Event name
              <input
                value={name}
                maxLength={40}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Version
              <input
                type="number"
                min="1"
                max="100"
                value={version}
                onChange={(e) => setVersion(Number(e.target.value))}
              />
            </label>
          </div>
          {fields.map(({ key, field: f }, i) => (
            <div className="formrow" key={i}>
              <label>
                Property
                <input
                  maxLength={40}
                  value={key}
                  onChange={(e) => update(i, { key: e.target.value, field: f })}
                />
              </label>
              <label>
                Type
                <select
                  value={f.type}
                  onChange={(e) => {
                    const type = e.target.value as Field["type"];
                    update(i, {
                      key,
                      field:
                        type === "enum"
                          ? { type, values: ["a", "b"] }
                          : type === "boolean"
                            ? { type }
                            : { type, min: 0, max: 100 },
                    });
                  }}
                >
                  {["enum", "boolean", "integer", "number"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              {f.type === "enum" && (
                <label>
                  Choices
                  <input
                    value={f.values?.join(",")}
                    onChange={(e) =>
                      update(i, {
                        key,
                        field: {
                          ...f,
                          values: e.target.value
                            .split(",")
                            .map((v) => v.trim()),
                        },
                      })
                    }
                  />
                </label>
              )}
              {numeric(f) &&
                (["min", "max"] as const).map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      type="number"
                      value={f[k]}
                      onChange={(e) =>
                        update(i, {
                          key,
                          field: { ...f, [k]: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                ))}
              <button
                aria-label={"Remove " + key}
                onClick={() => setFields(fields.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
          ))}
          <button
            disabled={fields.length >= 16}
            onClick={() =>
              setFields([...fields, { key: "", field: { type: "boolean" } }])
            }
          >
            + Add property
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button onClick={cancel}>Cancel</button>
        <button
          className="primary"
          disabled={busy || (!importing && !identifier(name))}
          onClick={submit}
        >
          Register schema
        </button>
      </div>
    </section>
  );
}
