import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
import { report } from "../app/data.ts";
registerHooks({
  resolve(id, ctx, next) {
    return next(["./data", "./transfer"].includes(id) ? id + ".ts" : id, ctx);
  },
});
const { initial, update } = await import("../app/repository.ts");
const { template, comparison } = await import("../app/transfer.ts");
const header = template[0].join(",") + "\r\n",
  line = template[1].join(",");
const batch = (csv) => ({ type: "import", csv });
const apply = (state, csv) => update(state, "atlas", batch(csv));
test("Malformed files and duplicate rows cannot partially commit", () => {
  const state = initial();
  for (const csv of [
    "",
    header,
    "bad\n" + line,
    header + '"unclosed',
    header.replaceAll(",", "|") + line,
    header +
      Array.from(
        { length: 101 },
        (_, i) =>
          "Brand " + i + ",mail" + i + "@brand.example,Startup,Pro,Active",
      ).join("\n"),
    header + line + ",extra",
    header + line.replace("Pro", "Other"),
    header + line.replace(".example", ".com"),
    header + line.replace("Active", "Unknown"),
    header + line + "\n" + line.toUpperCase(),
    header + line + "\n" + line.replace("Copper Finch", "Other"),
    header + line + "\n" + line.replace("hello", "other"),
  ]) {
    assert.throws(() => apply(state, csv));
  }
  assert.equal(state.spaces[0].log.length, 0);
});
test("Import, comparison, permissions, audit and persistence", () => {
  const state = initial(),
    csv =
      "\uFEFF" +
      header +
      line +
      '\n"Birch, Inc",info@birch.example,Startup,Starter,Canceled';
  const before = report(-29, 0);
  const next = JSON.parse(JSON.stringify(apply(state, csv)));
  const changed = report(-29, 0, next.spaces[0].log);
  assert.deepEqual(
    changed.values.slice(0, 3).map((x, i) => x - before.values[i]),
    [138, 99, 1],
  );
  assert.equal(next.spaces[0].imports[0].details.count, 2);
  assert.equal(next.spaces[1].log.length, 0);
  assert.throws(() => apply(next, csv));
  assert.throws(() => update(state, "harbor", batch(csv)));
  assert.equal(comparison(changed, before, 5).length, 3);
  const save = {
    type: "saveReport",
    preset: { s: -29, e: 0, name: "QA", mask: 5 },
  };
  for (const index of [1, 2]) {
    const member = update(state, "atlas", { type: "preview", index });
    assert.throws(() => apply(member, csv));
    if (index === 2) assert.throws(() => update(member, "atlas", save));
    else
      assert.equal(update(member, "atlas", save).spaces[0].reports[0].mask, 5);
  }
});
