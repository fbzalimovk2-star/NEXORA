import test from "node:test";
import assert from "node:assert/strict";
import { customers, report, profile } from "../app/data.ts";
test("Demo lifecycle reconciles charges, closing MRR and historical snapshots", () => {
  const original = report(-29, 0),
    past = report(-59, -30);
  const log = [];
  const customer = {
    id: customers.length,
    name: "New studio",
    email: "demo@new.example",
    segment: "Startup",
  };
  for (const [kind, plan, mrr, billed] of [
    ["Create", 2, 39, 39],
    ["Upgrade", 0, 249, 39],
    ["Downgrade", 1, 99, 39],
    ["Cancel", 1, 0, 39],
    ["Reactivate", 1, 99, 138],
    ["Archive", 1, 0, 138],
    ["Restore", 1, 0, 138],
  ]) {
    log.push({ ...customer, kind, plan });
    const r = report(-29, 0, JSON.parse(JSON.stringify(log)));
    assert.deepEqual(r.values, [
      original.values[0] + billed,
      original.values[1] + mrr,
      original.values[2] + Number(mrr > 0),
      original.values[3],
    ]);
    assert.equal(
      r.clients.reduce((v, c) => v + c.revenue, 0),
      r.values[0],
    );
    assert.equal(
      r.events.reduce((v, x) => v + x.amount, 0),
      r.values[0],
    );
    assert.equal(
      r.clients.reduce((v, c) => v + c.mrr, 0),
      r.values[1],
    );
    assert.deepEqual(report(-59, -30, log).values, past.values);
  }
  assert.throws(() => report(-29, 0, [...log, log[0]]));
  assert.deepEqual(report(-29, 0, []).values, original.values);
});
test("Opening customer churn reverses after reactivation", () => {
  const baseline = report(-29, 0);
  const c = baseline.clients.find((c) => c.opening && c.mrr);
  const action = {
    ...profile(c),
    name: c.name,
    id: c.id,
    plan: c.plan,
    kind: "Cancel",
  };
  assert.equal(report(-29, 0, [action]).losses, baseline.losses + 1);
  assert.equal(
    report(-29, 0, [action, { ...action, kind: "Reactivate" }]).losses,
    baseline.losses,
  );
  assert.throws(() => report(-29, 0, [action, action]));
});
