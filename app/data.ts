export const price = [249, 99, 39],
  plans = ["Business", "Pro", "Starter"];
export const num = (v: number) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const usd = (v: number) => "$" + num(v);
export const date = (day: number) => new Date(Date.UTC(2026, 10, 30 + day));
export const iso = (day: number) => date(day).toISOString().slice(0, 10);
const formatDate = (year: boolean) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
const shortDate = formatDate(false),
  longDate = formatDate(true);
export const label = (day: number, year = false) =>
  (year ? longDate : shortDate).format(date(day));
export const period = (s: number, e: number) =>
  label(s) + " – " + label(e, true);
export const metrics = [
  "Total revenue",
  "Monthly recurring revenue",
  "Active customers",
  "Churn rate",
];
export const fmt = (n: number, i: number) =>
  i < 2 ? usd(n) : i === 2 ? num(n) : num(n) + "%";
const prefixes =
  "Aster Mono Arco Flo Vanta Kinetic Loom North Pulse Atlas Prism Orbit Cedar Alto Pixel Sigma Cobalt Coral Horizon Flux Altoid Sora Spectra Forma Echo Cove Mint Delta Nero Helix Linear Nimbus Onyx Vector Slate Signal Bright Sol Ember Anchor Relay Canvas Link Terra Verve Element Spark Zenith Lumen Cloud Marble Base".split(
    " ",
  );
const suffixes =
  "Labs Works Tech Studio AI Systems Design Capital Cloud Logic Digital Media Partners Group Data Co Software Networks Health Finance Robotics Analytics Commerce Ventures Research Creative Solutions Technologies".split(
    " ",
  );
let seed = 301;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
export type Client = {
  id: number;
  name: string;
  plan: number;
  start: number;
  end: number;
  minute: number;
  email?: string;
  segment?: string;
  archived?: boolean;
};
export const customers: Client[] = [];
// Billing anniversaries follow 30-day cycles. Each cancellation replaces a renewal.
const volume = [
  22, 26, 25, 33, 30, 28, 35, 41, 36, 31, 35, 39, 37, 46, 50, 44, 39, 42, 48,
  46, 51, 56, 53, 47, 50, 57, 61, 54, 58, 65,
];
// Only browser-local mode and server-side change validation use the seed.
if (
  typeof window === "undefined" ||
  process.env.NEXT_PUBLIC_NEXORA_MODE !== "supabase"
) {
  for (let i = 0; i < 30; i++) {
    const day = i - 29;
    for (let j = 0; j < volume[i]; j++) {
      const id = customers.length,
        key = (id * 317 + 71) % (prefixes.length * suffixes.length);
      const age =
        j < Math.round(volume[i] * 0.12)
          ? 0
          : 1 + Math.floor(random() ** 1.35 * 19);
      const start = day - 30 * age;
      let end =
        age > 1 && random() < 0.105
          ? day - 30 * Math.floor(random() * Math.min(age, 5))
          : Infinity;
      if (end >= -29 && i % 3 === 1) end = Infinity;
      const plan =
        j % 9 === 0 || j % 9 === 5
          ? 0
          : j % 9 === 1 || j % 9 === 4 || j % 9 === 7
            ? 1
            : 2;
      customers.push({
        id,
        name:
          prefixes[key % prefixes.length] +
          " " +
          suffixes[Math.floor(key / prefixes.length)],
        plan,
        start,
        end,
        minute: Math.floor(random() * 1440),
      });
    }
  }
}
const active = (c: Client, d: number) => c.start <= d && c.end > d;
export const status = (c: Client, d: number) =>
  c.archived ? "Archived" : active(c, d) ? "Active" : "Churned";
function snapshot(day: number, customers: Client[]) {
  let count = 0,
    mrr = 0;
  for (const c of customers)
    if (active(c, day)) {
      count++;
      mrr += price[c.plan];
    }
  return { active: count, mrr };
}
function daily(day: number, customers: Client[]) {
  const byPlan = [0, 0, 0],
    events = [];
  for (const c of customers) {
    if (day < c.start || day > c.end || (day - c.start) % 30) continue;
    const setup = day === c.start && c.plan !== 2 ? ((c.id % 3) + 1) * 99 : 0;
    const amount = c.end === day ? 0 : price[c.plan] + setup;
    byPlan[c.plan] += amount;
    events.push({
      c,
      day,
      amount,
      type: !amount
        ? "Subscription canceled"
        : c.start === day
          ? "New subscription"
          : "Subscription renewed",
    });
  }
  events.sort((a, b) => b.c.minute - a.c.minute);
  return {
    day,
    ...snapshot(day, customers),
    byPlan,
    events,
    revenue: byPlan.reduce((s, v) => s + v, 0),
  };
}
function dataset(customers: Client[]) {
  return {
    customers,
    history: Array.from({ length: 366 }, (_, i) => daily(i - 365, customers)),
  };
}
export const datasets = {
  atlas: dataset(customers),
  harbor: dataset(
    customers
      .filter((_, i) => i % 3 === 0)
      .map((c, id) => ({
        ...c,
        id,
        name: "Bay " + c.name,
        plan: (c.plan + 1) % 3,
      })),
  ),
  lumen: dataset(
    customers
      .filter((_, i) => i % 5 === 0)
      .map((c, id) => ({
        ...c,
        id,
        name: "Oak " + c.name,
        plan: (c.plan + 2) % 3,
      })),
  ),
  empty: dataset([]),
};
export type Seed = keyof typeof datasets;

export const segments = ["Startup", "Mid-market", "Enterprise"];
export const actions = [
  "Create",
  "Edit",
  "Upgrade",
  "Downgrade",
  "Cancel",
  "Reactivate",
  "Archive",
  "Restore",
] as const;
export type Change = {
  kind: (typeof actions)[number];
  id: number;
  plan: number;
  name: string;
  email: string;
  segment: string;
};
export const titles = {
  Create: "New subscription",
  Edit: "Profile updated",
  Upgrade: "Subscription upgraded",
  Downgrade: "Subscription downgraded",
  Cancel: "Subscription canceled",
  Reactivate: "Subscription reactivated",
  Archive: "Customer archived",
  Restore: "Customer restored",
};
export const profile = (c: Client) => ({
  email:
    c.email ?? "team@" + c.name.toLowerCase().replaceAll(" ", "") + ".example",
  segment: c.segment ?? segments[c.id % 3],
});
// Replay changes at the close of the demo day. Prior invoices always retain their original plan.
export function replay(log: Change[], seed: Seed = "atlas") {
  const { customers, history } = datasets[seed];
  const accounts = customers.slice(),
    today = history.at(-1)!;
  const events: typeof today.events = [],
    byPlan = today.byPlan.slice();
  for (const item of log) {
    const { kind, id, plan, name, email, segment } = item;
    const old = accounts[id];
    if (
      !actions.includes(kind) ||
      !Number.isInteger(id) ||
      !Number.isInteger(plan) ||
      !plans[plan] ||
      !segments.includes(segment) ||
      typeof name !== "string" ||
      !name.trim() ||
      /^[=+@-]/.test(name.trim()) ||
      !/^\S+@\S+\.\S+$/.test(email)
    )
      throw Error("Check the company, email and plan.");
    if (kind === "Create" ? id !== accounts.length : !old)
      throw Error("Customer unavailable.");
    if (
      old &&
      (old.archived
        ? kind !== "Restore"
        : kind === "Restore" ||
          (kind === "Reactivate"
            ? old.end > 0
            : ["Cancel", "Upgrade", "Downgrade"].includes(kind) &&
              old.end <= 0) ||
          (kind === "Upgrade"
            ? plan >= old.plan
            : kind === "Downgrade"
              ? plan <= old.plan
              : plan !== old.plan))
    )
      throw Error("This subscription change is unavailable.");
    if (
      accounts.some(
        (c) =>
          c.id !== id &&
          (c.name.toLowerCase() === name.toLowerCase() ||
            profile(c).email.toLowerCase() === email.toLowerCase()),
      )
    )
      throw Error("A customer already uses this name or email.");
    const charge = kind === "Create" || kind === "Reactivate";
    const c: Client = {
      ...old,
      id,
      name,
      email,
      segment,
      plan,
      minute: old?.minute ?? 1439,
      start: old?.start ?? 0,
      archived: kind === "Archive",
      end: charge
        ? Infinity
        : kind === "Cancel" || kind === "Archive"
          ? Math.min(0, old.end)
          : old.end,
    };
    accounts[id] = c;
    const amount = charge ? price[plan] : 0;
    byPlan[plan] += amount;
    events.unshift({
      c: { ...c, minute: 1439 },
      day: 0,
      type: titles[kind],
      amount,
    });
  }
  const live = accounts.filter((c) => active(c, 0));
  return {
    accounts,
    today: {
      day: 0,
      events: [...events, ...today.events],
      byPlan,
      revenue: byPlan.reduce((a, b) => a + b, 0),
      active: live.length,
      mrr: live.reduce((a, c) => a + price[c.plan], 0),
    },
  };
}
// Compact, workspace-scoped rows from nexora_read. SQL null indicates an open subscription.
export type SourceRows = {
  customers: [
    string,
    string,
    string,
    number,
    number,
    boolean,
    number,
    number | null,
    string | null,
    number | null,
    number | null,
  ][];
  events: [
    number,
    number,
    number,
    keyof typeof titles | "Renew",
    number,
    string | null,
  ][];
};
export function hydrate(source: SourceRows) {
  const customers: Client[] = [],
    accounts: Client[] = [];
  source.customers.forEach(
    (
      [
        name,
        email,
        segment,
        start,
        minute,
        archived,
        plan,
        end,
        original,
        originalPlan,
        originalEnd,
      ],
      id,
    ) => {
      accounts.push({
        id,
        name,
        email,
        segment,
        start,
        minute,
        archived,
        plan,
        end: end ?? Infinity,
      });
      if (original !== null && originalPlan !== null)
        customers.push({
          id,
          name: original,
          start,
          minute,
          plan: originalPlan,
          end: originalEnd ?? Infinity,
        });
    },
  );
  const history = Array.from(
    { length: 366 },
    (_, i): ReturnType<typeof daily> => {
      const day = i - 365;
      return {
        day,
        ...snapshot(day, day === 0 ? accounts : customers),
        revenue: 0,
        byPlan: [0, 0, 0],
        events: [],
      };
    },
  );
  for (const [id, day, amount, kind, plan, name] of source.events) {
    const d = history[365 + day];
    const c =
      name === null
        ? customers[id]
        : { ...accounts[id], plan, name, minute: 1439 };
    d.events.push({
      day,
      amount,
      c,
      type: kind === "Renew" ? "Subscription renewed" : titles[kind],
    });
    d.byPlan[plan] += amount;
    d.revenue += amount;
  }
  return { customers, history, accounts };
}
export function report(
  s: number,
  e: number,
  log: Change[] = [],
  seed: Seed = "atlas",
  remote?: ReturnType<typeof hydrate>,
) {
  const { customers, history } = remote ?? datasets[seed];
  const { accounts, today } = remote
    ? { accounts: e === 0 ? remote.accounts : customers, today: history[365] }
    : replay(e === 0 ? log : [], seed);
  const days = history.slice(365 + s, 366 + e),
    last = e === 0 ? today : days.at(-1)!;
  days[days.length - 1] = last;
  const events = days
    .slice()
    .reverse()
    .flatMap((d) => d.events);
  const amounts = plans.map((_, i) =>
    days.reduce((sum, d) => sum + d.byPlan[i], 0),
  );
  const opening = snapshot(s - 1, customers);
  const losses = customers.filter(
    (c) => active(c, s - 1) && !active(accounts[c.id], e),
  ).length;
  const churn = (losses / (opening.active || 1)) * 100;
  const billed = new Map<number, number>();
  for (const x of events)
    billed.set(x.c.id, (billed.get(x.c.id) ?? 0) + x.amount);
  const clients = accounts
    .filter(
      (c) => c.start <= e && (c.end >= s || billed.has(c.id) || c.archived),
    )
    .map((c) => ({
      ...profile(c),
      opening:
        customers[c.id] && active(customers[c.id], s - 1)
          ? price[customers[c.id].plan]
          : 0,
      ...c,
      status: status(c, e),
      mrr: active(c, e) ? price[c.plan] : 0,
      revenue: billed.get(c.id) ?? 0,
    }))
    .sort((a, b) => b.start - a.start || b.minute - a.minute);
  return {
    s,
    e,
    days,
    events,
    amounts,
    clients,
    original: customers,
    accounts,
    values: [amounts.reduce((s, v) => s + v, 0), last.mrr, last.active, churn],
    losses,
  };
}
export type Report = ReturnType<typeof report>;
export const time = (c: Client) =>
  [Math.floor(c.minute / 60), c.minute % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
export function serializeCsv(rows: (number | string)[][]) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const safe =
            typeof value === "string"
              ? value.replace(/^(\s*[=+@-])/, "'$1")
              : String(value);
          return '"' + safe.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
}
export function download(name: string, rows: (number | string)[][]) {
  const csv = serializeCsv(rows);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
  );
  link.download = "Nexora-" + name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}
