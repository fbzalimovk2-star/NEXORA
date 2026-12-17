import { test } from "node:test";
import assert from "node:assert/strict";
import { report, serializeCsv, price, datasets } from "../app/data.ts";

test("Closing MRR, churn, movement and billing reconcile across all workspaces", () => {
  for (const [seed, { customers }] of Object.entries(datasets)) {
    for (const [s, e] of [
      [-179, 0],
      [-359, -180],
      [-29, 0],
      [-89, -25],
      [-6, 0],
      [0, 0],
    ]) {
      const r = report(s, e, [], seed);
      const open = customers.filter((c) => c.start < s && c.end >= s);
      const active = customers.filter((c) => c.start <= e && c.end > e);
      const mrr = (group) => group.reduce((sum, c) => sum + price[c.plan], 0);
      assert.equal(r.values[2], active.length);
      assert.equal(r.values[1], mrr(active));
      assert.equal(
        r.clients.reduce((sum, c) => sum + c.mrr - c.opening, 0),
        mrr(active) - mrr(open),
      );
      assert.equal(
        r.values[3],
        (open.filter((c) => c.end <= e).length / (open.length || 1)) * 100,
      );
      for (const sum of [
        r.days.reduce((a, d) => a + d.revenue, 0),
        r.clients.reduce((a, c) => a + c.revenue, 0),
        r.events.reduce((a, x) => a + x.amount, 0),
      ])
        assert.equal(sum, r.values[0]);
      assert.ok(r.events.every((x, i) => !i || x.day <= r.events[i - 1].day));
    }
  }
});
test("CSV preserves signed numbers, escapes quotes and neutralizes formula-like text", () => {
  assert.equal(
    serializeCsv([
      ['A, "B"', -4.2],
      [" =1+2", "+flag", "@demo", "-text"],
    ]),
    '"A, ""B""","-4.2"\r\n"\' =1+2","\'+flag","\'@demo","\'-text"',
  );
});
