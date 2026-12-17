import { useRef, useState } from "react";
import { Upload, X, Download, Trash2 } from "lucide-react";
import {
  download,
  metrics,
  plans,
  segments,
  period,
  type Report,
} from "./data";
import { preview, template, comparison } from "./transfer";
import { useSpace } from "./workspaces";

export function ImportCSV({ done }: { done: () => void }) {
  const { w, remote, send } = useSpace();
  const dialog = useRef<HTMLDialogElement>(null);
  const [csv, set] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [result, finish] = useState("");
  const [rows, show] = useState<ReturnType<typeof preview>>([]);
  const invalid = rows.filter((x) => x.error).length;
  async function read(file: File) {
    set("");
    finish("");
    fail("");
    show([]);
    wait(true);
    try {
      if (!/\.csv$/i.test(file.name) || file.size > 40000)
        throw Error("Choose a CSV file up to 40 KB.");
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      const accounts =
        remote?.accounts ??
        (await import("./data")).replay(w.log, w.seed).accounts;
      show(preview(text, accounts));
      set(text);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Cannot read CSV.");
    } finally {
      wait(false);
    }
  }
  async function submit() {
    wait(true);
    fail("");
    if (await send({ type: "import", csv })) {
      finish(
        rows.length +
          " customers and " +
          rows.length +
          " subscriptions imported into " +
          w.name +
          ".",
      );
      show([]);
      set("");
      done();
    } else
      fail(
        "Import failed. Check permissions and duplicates, then reload and try again.",
      );
    wait(false);
  }
  return (
    <>
      <button className="control" onClick={() => dialog.current?.showModal()}>
        <Upload />
        Import CSV
      </button>
      <dialog ref={dialog} className="batch" aria-label="Import customers">
        <section className="grid gap-4">
          <div className="row">
            <h2>Import customers</h2>
            <button
              aria-label="Close import"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <p>
            {w.name} · New customers only. Each subscription starts on Nov 30,
            2026 and charges one simulated month, even if canceled the same day.
          </p>
          <button
            className="control justify-self-start"
            onClick={() => download("template", template)}
          >
            <Download />
            Download template
          </button>
          <p>
            Use fictional .example emails. One row per customer, up to 100 rows.
            UTF-8 CSV.
          </p>
          <div className="guide">
            Segment · {segments.join(" / ")}
            <br />
            Plan · {plans.join(" / ")}
            <br />
            Status · Active / Canceled
          </div>
          <input
            className="control w-full min-w-0 file:mr-3 file:cursor-pointer"
            type="file"
            aria-label="Customer CSV"
            accept=".csv"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void read(f);
            }}
          />
          {error && (
            <p role="alert" className="red">
              {error}
            </p>
          )}
          {result && <p role="status">{result}</p>}
          {!!rows.length && (
            <>
              <strong role="status">
                {rows.length - invalid} ready · {invalid} invalid
              </strong>
              <div className="batchRows" tabIndex={0}>
                {rows.map((x) => (
                  <div key={x.line}>
                    <b>
                      {x.line} · {x.values[0]}
                    </b>
                    <p>{x.values.slice(1).join(" · ")}</p>
                    {x.error && <strong className="red">{x.error}</strong>}
                  </div>
                ))}
              </div>
              {invalid ? (
                <p>
                  Correct all errors and choose the revised CSV. No rows have
                  been imported.
                </p>
              ) : (
                <button
                  className="control primary"
                  disabled={busy}
                  onClick={submit}
                >
                  {busy ? "Importing…" : "Import " + rows.length + " rows"}
                </button>
              )}
            </>
          )}
        </section>
      </dialog>
    </>
  );
}

export function Reports({
  r,
  p,
  mask,
  select,
  range,
}: {
  r: Report;
  p: Report;
  mask: number;
  select: (m: number) => void;
  range: (d: [number, number]) => void;
}) {
  const { w, send, exportable } = useSpace();
  const [name, set] = useState(""),
    [busy, wait] = useState(false);
  const saved = w.reports ?? [];
  const exists = saved.some(
    (x) => x.name.toLowerCase() === name.trim().toLowerCase(),
  );
  const rows = comparison(r, p, mask);
  return (
    <div className="grid gap-4 min-w-0">
      <section className="panel reportPanel">
        <h2>Period comparison</h2>
        <div className="choices">
          {metrics.map((m, i) => (
            <label key={m}>
              <input
                type="checkbox"
                checked={!!(mask & (1 << i))}
                disabled={mask === 1 << i}
                onChange={() => select(mask ^ (1 << i))}
              />
              {m}
            </label>
          ))}
        </div>
        <div className="tablewrap" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {rows[0].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(1).map((row) => (
                <tr key={row[0]}>
                  {row.map((x, i) => (
                    <td key={i}>
                      {typeof x === "number" ? x.toLocaleString("en-US") : x}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Change is the difference from the previous period. Churn changes are
          in percentage points.
        </p>
      </section>
      <section className="panel reportPanel">
        <h2>Saved reports · {w.name}</h2>
        {exportable && (
          <form
            className="choices"
            onSubmit={async (e) => {
              e.preventDefault();
              wait(true);
              if (
                await send(
                  {
                    type: "saveReport",
                    preset: { name: name.trim(), s: r.s, e: r.e, mask },
                  },
                  "Report saved",
                )
              )
                set("");
              wait(false);
            }}
          >
            <input
              className="control"
              placeholder="Report name"
              aria-label="Report name"
              value={name}
              maxLength={40}
              onChange={(e) => set(e.target.value)}
            />
            <button
              className="primary control"
              disabled={busy || !name.trim() || (!exists && saved.length >= 25)}
            >
              {exists ? "Update shared report" : "Save shared report"}
            </button>
          </form>
        )}
        {!saved.length && <p>No reports saved in this workspace.</p>}
        {saved.map((x) => (
          <div className="row saved" key={x.name}>
            <button
              className="text-left"
              onClick={() => {
                range([x.s, x.e]);
                select(x.mask);
                set(x.name);
              }}
            >
              <strong>{x.name}</strong>
              <p>
                {period(x.s, x.e)} ·{" "}
                {metrics.filter((_, i) => x.mask & (1 << i)).join(" / ")}
              </p>
            </button>
            {exportable && (
              <button
                aria-label={"Delete " + x.name}
                onClick={async () => {
                  if (
                    confirm("Delete this shared report?") &&
                    (await send(
                      { type: "deleteReport", preset: x },
                      "Report deleted",
                    ))
                  )
                    set("");
                }}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
