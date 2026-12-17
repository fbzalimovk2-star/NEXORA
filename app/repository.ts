import { type Preset, validPreset, preview, changes } from "./transfer";
import { type SourceRows, type Change, type Seed, replay } from "./data";
export const roles = ["Admin", "Analyst", "Viewer"] as const;
export type Role = (typeof roles)[number];
type Member = { id?: number; name: string; role: Role };
export type Workspace = {
  id: string;
  name: string;
  seed: Seed;
  log: Change[];
  team: Member[];
  acting: number;
  days: number;
  reports?: Preset[];
  imports?: NonNullable<State["audit"]>;
};
export type State = {
  audit?: {
    id: number;
    action: string;
    subject: string;
    occurred_at: string;
    details: { actor: string; count?: number; role?: string };
  }[];
  source?: SourceRows;
  active: string;
  spaces: Workspace[];
  revision: number;
};
function company(
  id: string,
  name: string,
  seed: Seed,
  people: string[],
): Workspace {
  return {
    id,
    name,
    seed,
    log: [],
    days: 30,
    acting: 0,
    team: people.map((name, i) => ({ name, role: roles[i] })),
  };
}
export function initial(log: Change[] = []): State {
  replay(log);
  return {
    revision: 0,
    active: "atlas",
    spaces: [
      {
        ...company("atlas", "Atlas Studio", "atlas", [
          "Alex Morgan",
          "Sam Patel",
          "Mia Chen",
        ]),
        log,
      },
      company("harbor", "Harbor Digital", "harbor", [
        "Nina Reed",
        "Luis Vega",
        "Robin Shah",
      ]),
      company("lumen", "Lumen Labs", "lumen", [
        "Theo Park",
        "Ella Ross",
        "Max Davis",
      ]),
    ],
  };
}
export type Command =
  | { type: "import"; csv: string }
  | { type: "saveReport" | "deleteReport"; preset: Preset }
  | { type: "switch"; id: string }
  | { type: "preview"; index: number }
  | { type: "create"; name: string; id: string }
  | { type: "settings"; name: string; days: number }
  | { type: "customer"; change: Change | null }
  | { type: "add"; email?: string; name: string; role: Role }
  | { type: "remove"; index: number }
  | { type: "role"; index: number; role: Role };
export function currentSpace(state: State) {
  return state.spaces.find((s) => s.id === state.active)!;
}
export function permissions(w: Workspace) {
  const role = w.team[w.acting].role;
  return { admin: role === "Admin", exportable: role !== "Viewer" };
}
function check(ok: unknown, msg: string) {
  if (!ok) throw Error(msg);
}
export function importRows(w: Workspace, csv: string) {
  return preview(csv, replay(w.log, w.seed).accounts).map((x) => {
    if (x.error || !x.row) throw Error("Row " + x.line + " · " + x.error);
    return x.row;
  });
}
// Demo policy only. A hosted adapter must enforce authenticated membership and RLS on the server.
export function update(state: State, id: string, cmd: Command): State {
  const w = currentSpace(state);
  check(w.id === id, "Workspace changed. Reopen this view.");
  const next = { ...state, revision: state.revision + 1 };
  const patch = (fields: Partial<Workspace>) => ({
    ...next,
    spaces: state.spaces.map((s) => (s.id === id ? { ...w, ...fields } : s)),
  });
  if (cmd.type === "switch") {
    check(
      state.spaces.some((s) => s.id === cmd.id),
      "Unknown workspace",
    );
    return { ...next, active: cmd.id };
  }
  if (cmd.type === "preview") {
    check(w.team[cmd.index], "Unknown demo profile");
    return patch({ acting: cmd.index });
  }
  if (cmd.type === "saveReport" || cmd.type === "deleteReport") {
    check(
      permissions(w).exportable && validPreset(cmd.preset),
      "Invalid report or access",
    );
    const reports = (w.reports ?? []).filter(
      (p) => p.name.toLowerCase() !== cmd.preset.name.toLowerCase(),
    );
    if (cmd.type === "saveReport") reports.push(cmd.preset);
    check(reports.length <= 25, "Limit of 25 reports reached");
    return patch({ reports });
  }
  if ("preset" in cmd) throw Error("Invalid command");
  check(permissions(w).admin, "Only demo admins can make changes.");
  if (cmd.type === "import") {
    const rows = importRows(w, cmd.csv);
    const log = [...w.log, ...changes(rows)];
    replay(log, w.seed);
    const event = {
      id: next.revision,
      action: "import",
      subject: w.id,
      occurred_at: new Date().toISOString(),
      details: { actor: w.team[w.acting].name, count: rows.length },
    };
    return patch({ log, imports: [event, ...(w.imports ?? [])].slice(0, 30) });
  }
  if (cmd.type === "customer") {
    const log = cmd.change ? [...w.log, cmd.change] : [];
    replay(log, w.seed);
    return patch({ log });
  }
  if ("role" in cmd) check(roles.includes(cmd.role), "Unknown role");
  if ("name" in cmd) {
    const name = cmd.name.trim();
    check(name && name.length <= 40, "Enter a name of up to 40 characters.");
    if (cmd.type === "add") {
      check(
        !w.team.some((m) => m.name.toLowerCase() === name.toLowerCase()),
        "That member already exists.",
      );
      return patch({ team: [...w.team, { name, role: cmd.role }] });
    }
    check(
      !state.spaces.some(
        (s) =>
          (cmd.type === "create" || s.id !== id) &&
          s.name.toLowerCase() === name.toLowerCase(),
      ),
      "Workspace name already in use.",
    );
    if (cmd.type === "create") {
      check(!state.spaces.some((s) => s.id === cmd.id), "Duplicate workspace.");
      return {
        ...next,
        active: cmd.id,
        spaces: [
          ...state.spaces,
          company(cmd.id, name, "empty", [w.team[w.acting].name]),
        ],
      };
    }
    check([7, 30, 90].includes(cmd.days), "Invalid period");
    return patch({ name, days: cmd.days });
  }
  check(
    w.team[cmd.index] && cmd.index !== w.acting,
    "Switch demo profile before changing your own role.",
  );
  if (cmd.type === "remove")
    return patch({
      team: w.team.filter((_, i) => i !== cmd.index),
      acting: w.acting - Number(cmd.index < w.acting),
    });
  return patch({
    team: w.team.map((m, i) =>
      i === cmd.index ? { ...m, role: cmd.role } : m,
    ),
  });
}
// Keep browser storage behind a versioned snapshot and workspace-scoped command boundary.
export interface WorkspaceRepository {
  read(): State | Promise<State>;
  commit(
    id: string,
    revision: number,
    command: Command,
  ): State | Promise<State>;
  subscribe(refresh: () => void): () => void;
}
const key = "nexora-workspaces-v1";
const browserRepository = {
  read() {
    const raw = localStorage.getItem(key);
    if (!raw)
      return initial(
        JSON.parse(localStorage.getItem("nexora-demo-v1") ?? "[]"),
      );
    const state: State = JSON.parse(raw);
    for (const w of state.spaces) {
      permissions(w);
      replay(w.log, w.seed);
    }
    permissions(currentSpace(state));
    return state;
  },
  commit(id: string, revision: number, command: Command) {
    const state = this.read();
    check(
      state.revision === revision,
      "Data changed in another tab. Reload before saving.",
    );
    const next = update(state, id, command);
    localStorage.setItem(key, JSON.stringify(next));
    return next;
  },
  subscribe(refresh: () => void) {
    const sync = (event: StorageEvent) => {
      if (!event.key || event.key === key) refresh();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  },
};

export const hosted = process.env.NEXT_PUBLIC_NEXORA_MODE === "supabase";
async function request(body: object): Promise<State> {
  const response = await fetch("/api/repository", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (response.status === 401) location.replace("/signin");
  if (!response.ok)
    throw Error(
      response.status === 409
        ? "Another session changed this workspace. Reload before saving."
        : response.status === 403
          ? "This operation is unavailable."
          : response.status === 422
            ? "Check the details and account access, then retry."
            : "Supabase unavailable. Check the local server configuration.",
    );
  const state: State = await response.json();
  if (!state.source) throw Error("Missing workspace data");
  return state;
}
const channel = "nexora-development-sync";
const supabaseRepository: WorkspaceRepository = {
  read: () => request({}),
  async commit(id, revision, command) {
    const next = await request({ id, revision, command });
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(channel);
      bc.postMessage(next.revision);
      bc.close();
    }
    return next;
  },
  subscribe(refresh) {
    if (typeof BroadcastChannel === "undefined") return () => {};
    const bc = new BroadcastChannel(channel);
    bc.onmessage = (event) => {
      if (event.data === "logout") location.replace("/signin");
      else refresh();
    };
    return () => bc.close();
  },
};
export const repository: WorkspaceRepository = hosted
  ? supabaseRepository
  : browserRepository;

export async function logout() {
  try {
    const res = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    if (!res.ok) throw Error();
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(channel);
      bc.postMessage("logout");
      bc.close();
    }
    window.location.replace("/signin");
  } catch {
    window.alert(
      "Unable to confirm sign-out. Check your connection and retry.",
    );
  }
}
