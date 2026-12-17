import test from "node:test";
import assert from "node:assert/strict";
import { report } from "../app/data.ts";
test("Workspace seeds and logs are independent across reports and drill-downs", () => {
  const view = (seed, log = []) => report(-29, 0, log, seed);
  const atlas = view("atlas"),
    harbor = view("harbor"),
    empty = view("empty");
  assert.notDeepEqual(atlas.values, harbor.values);
  assert.deepEqual(empty.values, [0, 0, 0, 0]);
  const create = {
    id: 0,
    kind: "Create",
    plan: 1,
    name: "Crest Labs",
    email: "crest@demo.example",
    segment: "Startup",
  };
  const log = [create, { ...create, kind: "Upgrade", plan: 0 }];
  const changed = view("empty", log);
  assert.deepEqual(changed.values, [99, 249, 1, 0]);
  assert.deepEqual(report(0, 0, log, "empty").values, changed.values);
  assert.deepEqual(report(-30, -1, log, "empty").values, empty.values);
  assert.equal(changed.events.length, 2);
  assert.deepEqual(view("empty"), empty);
  for (const r of [atlas, harbor, view("lumen")]) {
    assert.ok(r.events.every((e) => e.c.name !== create.name));
    assert.equal(
      r.clients.reduce((sum, c) => sum + c.mrr, 0),
      r.values[1],
    );
    assert.equal(
      r.events.reduce((sum, e) => sum + e.amount, 0),
      r.values[0],
    );
  }
});
