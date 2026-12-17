import assert from "node:assert/strict";
import { hydrate, report } from "../app/data.ts";
export function checkParity(state) {
  const w = state.spaces.find((w) => w.id === state.active);
  const source = hydrate(state.source);
  for (const [s, e] of [
    [-29, 0],
    [-59, -30],
    [-89, 0],
    [-6, 0],
    [-179, 0],
    [0, 0],
  ]) {
    const local = report(s, e, w.log, w.seed),
      remote = report(s, e, w.log, w.seed, source);
    assert.deepEqual(remote.values, local.values);
    assert.deepEqual(remote.amounts, local.amounts);
    assert.equal(remote.events.length, local.events.length);
    assert.deepEqual(
      remote.clients.map((c) => [c.id, c.mrr, c.revenue, c.status]),
      local.clients.map((c) => [c.id, c.mrr, c.revenue, c.status]),
    );
  }
  console.log(w.id, "parity OK");
}
