import { useState, useRef } from "react";
import { type Change, type Report, plans, price, usd, segments } from "./data";
type Customer = Report["clients"][number];
export type Save = (action: Change | null) => Promise<void>;
export function Manage({
  customer: c,
  save,
  nextId,
  reset = false,
}: {
  customer?: Customer;
  save: Save;
  nextId?: number;
  reset?: boolean;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [editing, edit] = useState(false),
    [plan, setPlan] = useState(c?.plan ?? 2);
  const [pending, confirm] = useState<Change | null>(null),
    [error, fail] = useState("");
  const initial = {
    id: c?.id ?? nextId ?? -1,
    name: c?.name ?? "",
    email: c?.email ?? "",
    plan: c?.plan ?? 2,
    segment: c?.segment ?? segments[0],
  };
  function open(action: Change | null = null) {
    fail("");
    confirm(action);
    modal.current?.showModal();
  }
  const [busy, wait] = useState(false);
  async function commit() {
    if (busy) return;
    wait(true);
    try {
      await save(pending);
      modal.current?.querySelector("form")?.reset();
      modal.current?.close();
      edit(false);
      wait(false);
    } catch (e) {
      wait(false);
      fail(e instanceof Error ? e.message : "Unable to save");
    }
  }
  const kind = pending?.kind;
  const explanation =
    kind === "Archive"
      ? "Moves the customer to Archived and ends any active plan. Prior revenue stays in reports."
      : kind === "Restore"
        ? "Returns the customer to Churned. Reactivate separately to resume billing."
        : kind === "Cancel"
          ? "Ends the subscription immediately without a refund."
          : kind === "Edit"
            ? "Updates company and contact details."
            : pending
              ? plans[pending.plan] +
                " · " +
                usd(price[pending.plan]) +
                "/month. " +
                (kind === "Reactivate" || kind === "Create"
                  ? "One simulated month will be recorded."
                  : "MRR changes immediately. No mid-cycle charge or refund.")
              : "Restores only this workspace’s original customers and subscriptions. Team and workspace settings are kept. Your theme will be kept.";
  const form = (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        const fields = new FormData(e.currentTarget);
        const action: Change = {
          ...initial,
          kind: c ? "Edit" : "Create",
          name: String(fields.get("company")).trim(),
          email: String(fields.get("email")).trim(),
          segment: String(fields.get("segment")),
          plan: c ? c.plan : Number(fields.get("plan")),
        };
        open(action);
      }}
    >
      <label>
        Company
        <input
          required
          maxLength={60}
          name="company"
          defaultValue={initial.name}
        />
      </label>
      <label>
        Contact email
        <input
          required
          type="email"
          maxLength={100}
          name="email"
          defaultValue={initial.email}
          placeholder="team@studio.example"
        />
      </label>
      <label>
        Segment
        <select name="segment" defaultValue={initial.segment}>
          {segments.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      {!c && (
        <label>
          Plan
          <select name="plan" defaultValue={2}>
            {plans.map((t, i) => (
              <option value={i} key={t}>
                {t} · {usd(price[i])}/mo
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="flex gap-2">
        <button className="control primary">
          {c ? "Save changes" : "Create customer"}
        </button>
        <button
          type="button"
          className="control"
          onClick={() => (c ? edit(false) : modal.current?.close())}
        >
          Back
        </button>
      </div>
    </form>
  );
  return (
    <>
      {reset ? (
        <button className="control" onClick={() => open()}>
          Reset demo data
        </button>
      ) : !c ? (
        <button className="control primary" onClick={() => open()}>
          Add customer
        </button>
      ) : (
        <div className="manage">
          <p>
            {c.email} · {c.segment}
          </p>
          {editing ? (
            form
          ) : c.archived ? (
            <button
              className="control"
              onClick={() => open({ ...initial, kind: "Restore" })}
            >
              Restore customer
            </button>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <button className="control" onClick={() => edit(true)}>
                  Edit profile
                </button>
                <button
                  className="control"
                  onClick={() => open({ ...initial, kind: "Archive" })}
                >
                  Archive
                </button>
              </div>
              <h3>Subscription</h3>
              {c.mrr ? (
                <>
                  <div className="editor">
                    <label>
                      Monthly plan
                      <select
                        value={plan}
                        onChange={(e) => setPlan(Number(e.target.value))}
                      >
                        {plans.map((t, i) => (
                          <option key={t} value={i}>
                            {t} · {usd(price[i])}/mo
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {plan !== c.plan && (
                      <button
                        className="control primary"
                        onClick={() =>
                          open({
                            ...initial,
                            plan,
                            kind: plan < c.plan ? "Upgrade" : "Downgrade",
                          })
                        }
                      >
                        {plan < c.plan ? "Upgrade" : "Downgrade"}
                      </button>
                    )}
                    <button
                      className="control"
                      onClick={() => open({ ...initial, kind: "Cancel" })}
                    >
                      Cancel subscription
                    </button>
                  </div>
                </>
              ) : (
                <button
                  className="control primary"
                  onClick={() => open({ ...initial, kind: "Reactivate" })}
                >
                  Reactivate
                </button>
              )}
            </>
          )}
        </div>
      )}
      <dialog
        className="confirmBox"
        ref={modal}
        aria-label={reset ? "Reset demo data" : "Customer management"}
        onCancel={() => confirm(null)}
      >
        <section>
          <h2>
            {reset
              ? "Reset demo data?"
              : pending
                ? kind + " · " + pending.name
                : "Add customer"}
          </h2>
          <p>Simulation only · Nov 30, 2026</p>
          {!c && !reset && <div hidden={!!pending}>{form}</div>}
          {(pending || reset) && (
            <>
              <p>{explanation}</p>
              <div className="flex gap-2">
                <button
                  className="control"
                  onClick={() => {
                    fail("");
                    if (!reset && !c) confirm(null);
                    else modal.current?.close();
                  }}
                >
                  Back
                </button>
                <button
                  className="control primary"
                  disabled={busy}
                  onClick={commit}
                >
                  Confirm {kind?.toLowerCase() ?? "reset"}
                </button>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="red">
              {error}
            </p>
          )}
        </section>
      </dialog>
    </>
  );
}
