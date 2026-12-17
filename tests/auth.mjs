// Run with the five provisioned fictional accounts via scripts/test-auth.ps1.
// Adds and then removes one temporary cross-workspace membership. Keeps audit history.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { checkParity } from "./supabase-parity.mjs";
const users = JSON.parse(readFileSync(0, "utf8"));
const origin = "http://127.0.0.1:3172";
const api = "https://zikognlwfyzdqookjsjl.supabase.co/rest/v1/rpc/";
const key = process.env.NEXORA_PUBLISHABLE_KEY;
const post = (path, payload, cookie = "") =>
  fetch(origin + "/api/" + path, {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    redirect: "error",
    body: JSON.stringify(payload),
  });
const db = (name, payload, cookie) =>
  fetch(api + name, {
    method: "POST",
    headers: {
      apikey: key,
      ...(cookie
        ? { authorization: "Bearer " + cookie.slice(cookie.indexOf("=") + 1) }
        : {}),
      "content-type": "application/json",
    },
    redirect: "error",
    body: JSON.stringify(payload),
  });
const check = async (promise, status = 200) => {
  const response = await promise;
  assert.equal(response.status, status);
  return response;
};
const read = async (c) => (await check(post("repository", {}, c))).json();
const commit = async (cookie, state, command, status = 200) => {
  const r = await check(
    post(
      "repository",
      { id: state.active, revision: state.revision, command },
      cookie,
    ),
    status,
  );
  if (r.ok) return r.json();
};
const cookies = [];
try {
  assert.ok(key?.startsWith("sb_publishable_"));
  assert.equal(
    (await fetch(origin + "/", { redirect: "manual" })).headers.get("location"),
    "/signin",
  );
  await check(post("repository", {}), 401);
  assert.ok(!(await db("nexora_read", {})).ok);
  for (const u of users) {
    const r = await check(post("session", { action: "login", ...u }), 204);
    const set = r.headers.get("set-cookie");
    assert.ok(/httponly/i.test(set) && /samesite=strict/i.test(set));
    cookies.push(set.split(";")[0]);
  }
  const [admin, analyst, , other] = cookies;
  const a = await read(admin),
    h = await read(other);
  assert.equal(a.active, "atlas");
  assert.equal(h.active, "harbor");
  for (const [i, c] of cookies.entries()) {
    const s = await read(c);
    assert.equal(s.spaces.length, 1);
    assert.equal(s.active, ["atlas", "atlas", "atlas", "harbor", "lumen"][i]);
    if ([0, 3, 4].includes(i)) checkParity(s);
    const w = s.spaces[0];
    assert.equal(
      w.team[w.acting].role,
      ["Admin", "Analyst", "Viewer", "Admin", "Admin"][i],
    );
    const foreign = i >= 3 ? "atlas" : "harbor";
    await commit(c, s, { type: "switch", id: foreign }, 403);
    await commit(c, s, { type: "preview", index: 0 }, 403);
    await commit(c, s, { type: "role", index: w.acting, role: "Admin" }, 403);
    const direct = (cmd, target = s.active) =>
      db("nexora_commit", { target, expected: s.revision, cmd }, c);
    await check(direct({ type: "preview", index: 0 }), 403);
    await check(direct({ type: "switch", id: foreign }), 403);
    await check(
      direct({ type: "settings", name: "Denied", days: 7 }, foreign),
      403,
    );
    await check(
      direct({ type: "role", memberId: w.team[w.acting].id, role: "Admin" }),
      403,
    );
    await check(db("nexora_export", { target: foreign }, c), 403);
    const csv =
      "Company,Email,Segment,Plan,Status\nFlint Test,team@flint.example,Startup,Pro,Active";
    const batch = {
      type: "import",
      rows: [
        {
          kind: "Create",
          name: "Flint Test",
          email: "team@flint.example",
          segment: "Startup",
          plan: 1,
          status: "Active",
          id: s.source.customers.length,
        },
      ],
    };
    await check(direct(batch, foreign), 403);
    await commit(
      c,
      s,
      { type: "import", csv: "bad" },
      i === 1 || i === 2 ? 403 : 422,
    );
    if (i === 1 || i === 2) {
      await check(direct(batch), 403);
      await commit(c, s, { type: "import", csv }, 403);
    }
    const custom = await check(
      post(
        "repository",
        {
          id: s.active,
          revision: s.revision,
          exportRequest: { page: 6, s: -29, e: 0, mask: 1 },
        },
        c,
      ),
      i === 2 ? 403 : 200,
    );
    if (custom.ok) {
      const result = await custom.text();
      assert.ok(result.includes("Total revenue") && !result.includes("Churn"));
    }
    if (i === 2)
      await commit(
        c,
        s,
        {
          type: "saveReport",
          preset: { name: "Denied", s: -6, e: 0, mask: 1 },
        },
        403,
      );

    const exported = await check(
      post(
        "repository",
        {
          id: s.active,
          revision: s.revision,
          exportRequest: { page: 0, s: -29, e: 0 },
        },
        c,
      ),
      i === 2 ? 403 : 200,
    );
    if (exported.ok)
      assert.ok((await exported.text()).includes("Total revenue"));
    if (i === 1 || i === 2) {
      assert.equal(s.audit.length, 0);
      for (const cmd of [
        { type: "settings", name: "Denied", days: 7 },
        { type: "add", name: "Denied", email: users[3].email, role: "Admin" },
        {
          type: "customer",
          change: {
            kind: "Create",
            id: 0,
            plan: 0,
            name: "Denied",
            email: "no@demo.example",
            segment: "Startup",
          },
        },
      ]) {
        await commit(c, s, cmd, 403);
        await check(direct(cmd), 403);
      }
    }
    console.log("Permission checks passed for user", i);
  }
  const preset = { name: "QA " + Date.now(), s: -6, e: 0, mask: 5 };
  await commit(analyst, await read(analyst), { type: "saveReport", preset });
  try {
    assert.ok(
      (await read(cookies[2])).spaces[0].reports.some(
        (x) => x.name === preset.name,
      ),
    );
    assert.ok(
      !(await read(other)).spaces[0].reports.some(
        (x) => x.name === preset.name,
      ),
    );
  } finally {
    await commit(analyst, await read(analyst), {
      type: "deleteReport",
      preset,
    });
  }
  console.log("Report persistence and isolation passed");
  let added = false;
  try {
    let hs = await commit(other, h, {
      type: "add",
      role: "Viewer",
      email: users[1].email,
      name: "Sam Patel",
    });
    added = true;
    const t = await read(analyst);
    assert.equal(t.spaces.length, 2);
    const selected = await commit(analyst, t, { type: "switch", id: "harbor" });
    assert.equal(selected.active, "harbor");
    assert.equal(selected.source.customers.length, h.source.customers.length);
    assert.equal((await read(admin)).active, "atlas");
    const payload = {
      id: "harbor",
      revision: selected.revision,
      exportRequest: { page: 0, s: -29, e: 0 },
    };
    await check(post("repository", payload, analyst), 403);
    const index = hs.spaces
      .find((w) => w.id === "harbor")
      .team.findIndex((m) => m.name === "Sam Patel");
    hs = await commit(other, hs, { type: "role", index, role: "Analyst" });
    assert.equal(hs.audit[0].action, "role");
    await check(
      post("repository", { ...payload, revision: hs.revision }, analyst),
    );
    await commit(analyst, hs, { type: "role", index, role: "Admin" }, 403);
  } finally {
    if (added) {
      const hs = await read(other),
        index = hs.spaces
          .find((w) => w.id === "harbor")
          .team.findIndex((m) => m.name === "Sam Patel");
      const removed = await commit(other, hs, { type: "remove", index });
      assert.equal(removed.audit[0].action, "remove");
    }
  }
  const revoked = await read(analyst);
  assert.equal(revoked.spaces.length, 1);
  assert.equal(revoked.active, "atlas");
  await check(db("nexora_export", { target: "harbor" }, analyst), 403);
  console.log("Workspace-specific grants, live revocation and audit passed");
} finally {
  for (const c of cookies) {
    await check(post("session", { action: "logout" }, c), 204);
    await check(post("repository", {}, c), 401);
  }
  console.log("Session revocation verified:", cookies.length);
}
