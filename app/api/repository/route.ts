import { comparison, validPreset } from "../../transfer";
import {
  currentSpace,
  importRows,
  permissions,
  update,
  type Command,
  type State,
} from "../../repository";
import { input, session, rpc, Failure, problem } from "../../lib/session";
import {
  serializeCsv,
  hydrate,
  report,
  plans,
  metrics,
  period,
  iso,
  time,
} from "../../data";

function valid(cmd: Command) {
  switch (cmd?.type) {
    case "import":
      return typeof cmd.csv === "string" && cmd.csv.length <= 40000;
    case "saveReport":
    case "deleteReport":
      return validPreset(cmd.preset);
    case "switch":
      return typeof cmd.id === "string";
    case "create":
      return (
        typeof cmd.name === "string" &&
        typeof cmd.id === "string" &&
        /^[a-f0-9-]{36}$/.test(cmd.id)
      );
    case "remove":
    case "role":
      return Number.isSafeInteger(cmd.index);
    case "add":
      return (
        typeof cmd.name === "string" &&
        typeof cmd.email === "string" &&
        cmd.email.length <= 254
      );
    case "settings":
      return typeof cmd.name === "string";
    case "customer": {
      const c = cmd.change;
      return (
        c === null ||
        !!(
          c &&
          typeof c.name === "string" &&
          typeof c.email === "string" &&
          c.email.length <= 100 &&
          c.name.length <= 60 &&
          Object.keys(c).length === 6
        )
      );
    }
    default:
      return false;
  }
}

type ExportRequest = {
  page: number;
  s: number;
  e: number;
  ids?: number[];
  filter?: string;
  mask?: number;
};
function exportReport(
  state: State,
  { page, s, e, ids, filter, mask }: ExportRequest,
) {
  if (
    !state.source ||
    ![0, 1, 2, 3, 6].includes(page) ||
    !Number.isInteger(s) ||
    !Number.isInteger(e) ||
    s < -179 ||
    s > e ||
    e > 0
  )
    throw new Failure(422);
  const w = currentSpace(state),
    source = hydrate(state.source);
  const r = report(s, e, w.log, w.seed, source),
    p = report(2 * s - e - 1, s - 1, [], w.seed, source);
  let rows: (string | number)[][];
  if (page === 6) {
    if (
      typeof mask !== "number" ||
      !Number.isInteger(mask) ||
      mask < 1 ||
      mask > 15
    )
      throw new Failure(422);
    rows = comparison(r, p, mask);
  } else if (page === 2) {
    if (!Array.isArray(ids) || !ids.every(Number.isSafeInteger))
      throw new Failure(422);
    const byId = new Map(r.clients.map((c) => [c.id, c]));
    rows = [
      [
        "Customer",
        "Plan",
        "Status",
        "MRR",
        "Revenue",
        "Joined",
        "Segment",
        "Contact",
      ],
    ];
    for (const id of new Set(ids)) {
      const c = byId.get(id);
      if (c)
        rows.push([
          c.name,
          plans[c.plan],
          c.status,
          c.mrr,
          c.revenue,
          iso(c.start),
          c.segment,
          c.email,
        ]);
    }
  } else if (page === 3) {
    rows = [
      ["Date", "Time UTC", "Event", "Customer", "Plan", "USD"],
      ...r.events
        .filter((x) => !filter || filter === "All events" || x.type === filter)
        .map((x) => [
          iso(x.day),
          time(x.c),
          x.type,
          x.c.name,
          plans[x.c.plan],
          x.amount,
        ]),
    ];
  } else
    rows = [
      ["Metric", period(s, e), period(p.s, p.e)],
      ...metrics.map((m, i) => [
        m + (i === 3 ? " (%)" : ""),
        +r.values[i].toFixed(2),
        +p.values[i].toFixed(2),
      ]),
      [],
      ["Date", "Revenue", "MRR", "Active customers", ...plans],
      ...r.days.map((d) => [
        iso(d.day),
        d.revenue,
        d.mrr,
        d.active,
        ...d.byPlan,
      ]),
    ];
  return new Response(serializeCsv(rows), {
    headers: {
      "Content-Type": "text/csv;charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="Nexora.csv"',
    },
  });
}
export async function POST(req: Request) {
  try {
    const { id, revision, command, exportRequest } = await input(req);
    const token = await session();
    const headers = { "Cache-Control": "private, no-store" };
    if (exportRequest) {
      if (typeof id !== "string") throw new Failure(422);
      const state = await rpc(token, "export", { target: id });
      if (state.revision !== revision) throw new Failure(409);
      return exportReport(state, exportRequest);
    }
    const state = await rpc(token, "read", {
      with_data: command === undefined,
    });
    if (command === undefined) return Response.json(state, { headers });
    const w = currentSpace(state);
    if (
      w.id !== id ||
      command?.type === "preview" ||
      (command?.type !== "switch" &&
        (["saveReport", "deleteReport"].includes(command?.type)
          ? !permissions(w).exportable
          : !permissions(w).admin))
    )
      throw new Failure(403);
    if (!valid(command)) throw new Failure(422);
    if (state.revision !== revision) throw new Failure(409);
    if (
      command.type === "switch" &&
      !state.spaces.some((s) => s.id === command.id)
    )
      throw new Failure(403);
    if (command.type === "role" || command.type === "remove") {
      if (!w.team[command.index] || command.index === w.acting)
        throw new Failure(403);
      command.memberId = w.team[command.index].id;
    }
    try {
      update(state, id, command);
    } catch {
      throw new Failure(422);
    }
    const saved = await rpc(token, "commit", {
      expected: revision,
      target: id,
      cmd:
        command.type === "import"
          ? { type: "import", rows: importRows(w, command.csv) }
          : command,
    });
    return Response.json(saved, { headers });
  } catch (e) {
    return problem(e);
  }
}
