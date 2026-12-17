import {
  profile,
  segments,
  plans,
  metrics,
  period,
  type Change,
  type Client,
  type Report,
} from "./data";
export type Preset = { name: string; s: number; e: number; mask: number };
export type Entry = Change & { status: string };
export const template = [
  ["Company", "Email", "Segment", "Plan", "Status"],
  ["Copper Finch", "hello@copperfinch.example", "Startup", "Pro", "Active"],
];
function fields(line: string) {
  const out: string[] = [];
  const re = /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y;
  while (true) {
    const m = re.exec(line);
    if (!m) throw Error("Invalid quoting");
    out.push((m[1] ?? m[2]).replaceAll('""', '"').trim());
    if (!m[3]) return out;
  }
}
export function preview(csv: string, accounts: Client[]) {
  const lines = csv
    .replace(/^\uFEFF/, "")
    .trimEnd()
    .split(/\r\n?|\n/);
  if (lines.length < 2 || lines.length > 101)
    throw Error("Choose a CSV with 1–100 data rows.");
  const header = fields(lines.shift()!);
  if (
    header.length !== template[0].length ||
    header.some(
      (value, i) => value.toLowerCase() !== template[0][i].toLowerCase(),
    )
  )
    throw Error("Use the five columns in the template, in order.");
  const names = new Set(accounts.map((c) => c.name.toLowerCase())),
    emails = new Set(accounts.map((c) => profile(c).email.toLowerCase()));
  return lines.map((line, i) => {
    let values: string[] = [];
    try {
      values = fields(line);
    } catch {
      return { line: i + 2, error: "Invalid quoting", values };
    }
    const [name, email, segment, tier, status] = values;
    const plan = plans.indexOf(tier);
    let error = "";
    if (values.length !== 5) error = "Expected five columns";
    else if (!name || name.length > 60 || /^[=+@-]|[\x00-\x1F]/.test(name))
      error = "Invalid company";
    else if (
      email.length > 100 ||
      !/^[a-z0-9][a-z0-9._+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.example$/i.test(
        email,
      )
    )
      error = "Use a fictional .example email";
    else if (!segments.includes(segment)) error = "Unknown segment";
    else if (plan < 0) error = "Unknown plan";
    else if (!["Active", "Canceled"].includes(status)) error = "Unknown status";
    else if (names.has(name.toLowerCase())) error = "Duplicate company";
    else if (emails.has(email.toLowerCase())) error = "Duplicate email";
    const row: Entry = {
      kind: "Create",
      id: accounts.length + i,
      plan,
      name,
      email,
      segment,
      status,
    };
    if (!error) {
      names.add(name.toLowerCase());
      emails.add(email.toLowerCase());
    }
    return { line: i + 2, values, error, row };
  });
}
export function changes(rows: Entry[]): Change[] {
  return rows.flatMap(({ status, ...c }) =>
    status === "Active" ? [c] : [c, { ...c, kind: "Cancel" as const }],
  );
}
export function validPreset(p: Preset) {
  return (
    !!p &&
    typeof p.name === "string" &&
    !!p.name.trim() &&
    p.name.length <= 40 &&
    [p.s, p.e, p.mask].every(Number.isInteger) &&
    p.s >= -179 &&
    p.s < p.e &&
    p.e <= 0 &&
    p.mask > 0 &&
    p.mask < 16
  );
}
export function comparison(r: Report, p: Report, mask: number) {
  return [
    ["Metric", period(r.s, r.e), period(p.s, p.e), "Change"],
    ...metrics.flatMap((m, i) =>
      mask & (1 << i)
        ? [
            [
              m + (i === 3 ? " (%)" : i < 2 ? " (USD)" : ""),
              +r.values[i].toFixed(2),
              +p.values[i].toFixed(2),
              +(r.values[i] - p.values[i]).toFixed(2),
            ],
          ]
        : [],
    ),
  ];
}
