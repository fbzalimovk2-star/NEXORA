import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useMemo,
  type ReactNode,
} from "react";
import { Building2, ChevronsUpDown, X } from "lucide-react";
import {
  currentSpace,
  permissions,
  repository,
  hosted,
  roles,
  type Role,
  type State,
  type Workspace,
  type Command,
} from "./repository";
import { hydrate, titles, type Change } from "./data";
type Scope = {
  remote?: ReturnType<typeof hydrate>;
  revision: number;
  audit: State["audit"];
  w: Workspace;
  spaces: Workspace[];
  admin: boolean;
  exportable: boolean;
  send: (cmd: Command, msg?: string) => Promise<boolean>;
  save: (change: Change | null) => Promise<void>;
};
const Context = createContext<Scope | null>(null);
export function useSpace() {
  return useContext(Context)!;
}
export function Provider({ children }: { children: ReactNode }) {
  const [state, set] = useState<State | null>(null),
    [note, message] = useState("");
  useEffect(() => {
    let alive = true,
      request = 0;
    const load = async () => {
      const current = ++request;
      try {
        const next = await repository.read();
        if (alive && current === request)
          set((old) =>
            hosted &&
            old &&
            old.active === next.active &&
            old.revision > next.revision
              ? old
              : next,
          );
      } catch {
        if (alive && current === request)
          message(
            hosted
              ? "Unable to load workspace. Reload or sign in again."
              : "Workspace data unavailable. Check browser storage and reload.",
          );
      }
    };
    load();
    const stop = repository.subscribe(load);
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted && hosted) location.reload();
    };
    const timer = hosted
      ? window.setInterval(() => {
          if (!document.hidden) load();
        }, 60000)
      : undefined;
    const resume = () => {
      if (hosted && !document.hidden) load();
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", restore);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", restore);
      alive = false;
      stop();
    };
  }, []);
  useEffect(() => {
    if (note && state) {
      const t = setTimeout(() => message(""), 4500);
      return () => clearTimeout(t);
    }
  }, [note, state]);
  const remote = useMemo(
    () => (state?.source ? hydrate(state.source) : undefined),
    [state],
  );
  if (!state)
    return (
      <p className="p-6" role="status">
        {note || "Loading workspaces…"}
      </p>
    );
  const w = currentSpace(state),
    revision = state.revision;
  async function commit(cmd: Command, msg: string) {
    const next = await repository.commit(w.id, revision, cmd);
    set((old) =>
      hosted &&
      old &&
      old.active === next.active &&
      old.revision > next.revision
        ? old
        : next,
    );
    message(msg);
  }
  async function send(cmd: Command, msg = "") {
    try {
      await commit(cmd, msg);
      return true;
    } catch (error) {
      message(error instanceof Error ? error.message : "Unable to save.");
      return false;
    }
  }
  async function save(change: Change | null) {
    await commit(
      { type: "customer", change },
      change
        ? titles[change.kind] + " · " + change.name
        : "Customer data reset for " + w.name,
    );
  }
  return (
    <Context.Provider
      key={[
        w.id,
        w.acting,
        w.team[w.acting].id,
        w.team[w.acting].role,
        w.days,
      ].join("-")}
      value={{
        audit: hosted ? state.audit : w.imports,
        revision,
        remote,
        w,
        spaces: state.spaces,
        ...permissions(w),
        send,
        save,
      }}
    >
      {children}
      {note && (
        <div className="notice" role="status">
          {note}
        </div>
      )}
    </Context.Provider>
  );
}
export function Switcher() {
  const { w, spaces, send, admin } = useSpace();
  const ref = useRef<HTMLDialogElement>(null);
  const [error, fail] = useState("");
  return (
    <>
      <label className="companyPicker" title={w.name}>
        <Building2 size={17} />
        <span>{w.name}</span>
        <ChevronsUpDown size={14} />
        <select
          aria-label="Switch workspace"
          value={w.id}
          onChange={(e) => {
            if (e.target.value === "new") {
              fail("");
              ref.current?.showModal();
            } else send({ type: "switch", id: e.target.value });
          }}
        >
          {spaces.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
          {admin && <option value="new">＋ Create workspace</option>}
        </select>
      </label>
      <dialog className="confirmBox" aria-label="Create workspace" ref={ref}>
        <section>
          <div className="row">
            <h2>Create workspace</h2>
            <button aria-label="Close" onClick={() => ref.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <p>
            {hosted
              ? "Start an empty workspace with your account as Admin."
              : "Start with an empty customer directory and your fictional admin profile."}
          </p>
          <form
            className="editor"
            onSubmit={async (e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name"),
              ).trim();
              if (
                !name ||
                spaces.some((s) => s.name.toLowerCase() === name.toLowerCase())
              )
                return fail("Choose a unique workspace name.");
              if (
                await send(
                  { type: "create", name, id: crypto.randomUUID() },
                  "Workspace created",
                )
              )
                location.hash = "customers";
              else fail("Unable to save. Check storage and reload.");
            }}
          >
            <label>
              Workspace name
              <input name="name" required maxLength={40} />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="control primary">Create workspace</button>
          </form>
        </section>
      </dialog>
    </>
  );
}
export function WorkspaceSettings() {
  const { admin, w, send } = useSpace();
  return (
    <>
      <p>
        {w.team[w.acting].name} · {w.team[w.acting].role}
      </p>
      {admin ? (
        <form
          className="editor"
          key={w.name}
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            send(
              {
                type: "settings",
                name: String(data.get("name")),
                days: Number(data.get("days")),
              },
              "Workspace settings saved",
            );
          }}
        >
          <label>
            Workspace name
            <input name="name" required maxLength={40} defaultValue={w.name} />
          </label>
          <label>
            Default reporting period
            <select name="days" defaultValue={w.days}>
              {[7, 30, 90].map((d) => (
                <option key={d} value={d}>
                  Last {d} days
                </option>
              ))}
            </select>
          </label>
          <button className="control">Save workspace</button>
        </form>
      ) : (
        <p>
          {w.name} · Last {w.days} days · Admin access required to edit.
        </p>
      )}
    </>
  );
}
export function Team() {
  const { admin, w, send } = useSpace();
  return (
    <section className="panel team">
      <div className="row">
        <h2>
          {w.name} · {w.team.length} members
        </h2>
        {hosted ? (
          <span>{w.team[w.acting].role}</span>
        ) : (
          <label className="control">
            Demo profile · {w.team[w.acting].name}
            <ChevronsUpDown size={15} />
            <select
              aria-label="Demo profile"
              value={w.acting}
              onChange={(e) =>
                send({ type: "preview", index: Number(e.target.value) })
              }
            >
              {w.team.map((m, i) => (
                <option key={i} value={i}>
                  {m.name} · {m.role}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {hosted ? (
        <p>
          Membership is scoped to {w.name}. Role changes apply to the next
          request.
        </p>
      ) : (
        <p>
          Switch fictional profiles to preview permissions. These local controls
          provide no authentication or security.
        </p>
      )}
      <div className="tablewrap" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>Member</th>
              <th>Role</th>
              <th>Access</th>
              {admin && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {w.team.map((m, i) => (
              <tr key={m.name}>
                <td>
                  {m.name}
                  {i === w.acting ? " · You" : ""}
                </td>
                <td>
                  {admin && i !== w.acting ? (
                    <label className="control small">
                      {m.role}
                      <ChevronsUpDown />
                      <select
                        aria-label={"Role for " + m.name}
                        value={m.role}
                        onChange={(e) =>
                          send(
                            {
                              type: "role",
                              index: i,
                              role: e.target.value as Role,
                            },
                            "Role updated",
                          )
                        }
                      >
                        {roles.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    m.role
                  )}
                </td>
                <td>
                  {
                    {
                      Admin: "Manage workspace and data",
                      Analyst: "View and export",
                      Viewer: "View only",
                    }[m.role]
                  }
                </td>
                {admin && (
                  <td>
                    {i !== w.acting && (
                      <button
                        onClick={() => {
                          if (
                            window.confirm(
                              "Remove " + m.name + " from " + w.name + "?",
                            )
                          )
                            send(
                              { type: "remove", index: i },
                              "Member removed",
                            );
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {admin && (
        <>
          <h2>{hosted ? "Add member" : "Add demo member"}</h2>
          <p>
            {hosted
              ? "Enter the email of a confirmed account. No invitation will be sent."
              : "Use a fictional name. No invitations are sent."}
          </p>
          <form
            className="editor"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget,
                data = new FormData(form);
              if (
                await send(
                  {
                    type: "add",
                    email: hosted ? String(data.get("email")) : undefined,
                    name: String(data.get("name")),
                    role: data.get("role") as Role,
                  },
                  "Member added",
                )
              )
                form.reset();
            }}
          >
            {hosted && (
              <label>
                Account email
                <input type="email" name="email" required maxLength={254} />
              </label>
            )}
            <label>
              Display name
              <input name="name" required maxLength={32} />
            </label>
            <label>
              Role
              <select name="role" defaultValue="Viewer">
                {roles.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <button className="control primary">Add member</button>
          </form>
        </>
      )}
    </section>
  );
}
