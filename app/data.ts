export const price = [249, 99, 39],
  plans = ["Business", "Pro", "Starter"];
export const num = (v: number) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const usd = (v: number) => "$" + num(v);
export const date = (day: number) => new Date(Date.UTC(2026, 10, 30 + day));
export const iso = (day: number) => date(day).toISOString().slice(0, 10);
export const label = (day: number, year = false) =>
  date(day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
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
};
export const customers: Client[] = [];
// Billing anniversaries follow 30-day cycles. Each cancellation replaces a renewal.
const volume = [
  22, 26, 25, 33, 30, 28, 35, 41, 36, 31, 35, 39, 37, 46, 50, 44, 39, 42, 48,
  46, 51, 56, 53, 47, 50, 57, 61, 54, 58, 65,
];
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
const active = (c: Client, d: number) => c.start <= d && c.end > d;
export const status = (c: Client, d: number) =>
  active(c, d) ? "Active" : "Churned";
function snapshot(day: number) {
  const live = customers.filter((c) => active(c, day));
  return {
    active: live.length,
    mrr: live.reduce((s, c) => s + price[c.plan], 0),
  };
}
function daily(day: number) {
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
    ...snapshot(day),
    byPlan,
    events,
    revenue: byPlan.reduce((s, v) => s + v, 0),
  };
}
const history = Array.from({ length: 366 }, (_, i) => daily(i - 365));
export function report(s: number, e: number) {
  const days = history.slice(365 + s, 366 + e),
    last = days.at(-1)!;
  const events = days.flatMap((d) => d.events).sort((a, b) => b.day - a.day);
  const amounts = plans.map((_, i) =>
    days.reduce((sum, d) => sum + d.byPlan[i], 0),
  );
  const losses = customers.filter((c) => active(c, s - 1) && c.end <= e).length;
  const churn = (losses / snapshot(s - 1).active) * 100;
  const clients = customers
    .filter((c) => c.start <= e && c.end >= s)
    .map((c) => ({
      ...c,
      status: status(c, e),
      mrr: active(c, e) ? price[c.plan] : 0,
      revenue: events.reduce((sum, x) => sum + (x.c === c ? x.amount : 0), 0),
    }))
    .sort((a, b) => b.start - a.start || b.minute - a.minute);
  return {
    s,
    e,
    days,
    events,
    amounts,
    clients,
    values: [amounts.reduce((s, v) => s + v, 0), last.mrr, last.active, churn],
    losses,
  };
}
export type Report = ReturnType<typeof report>;
export const time = (c: Client) =>
  [Math.floor(c.minute / 60), c.minute % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
export function download(name: string, rows: (number | string)[][]) {
  const csv = rows
    .map((r) =>
      r.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(","),
    )
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
  );
  link.download = "Nexora-" + name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}
