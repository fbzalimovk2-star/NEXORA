"use client";
import { Reports, ImportCSV } from "./reports";
import { comparison } from "./transfer";
import { FileChartColumn } from "lucide-react";
import {
  useMemo,
  useCallback,
  useState,
  useSyncExternalStore,
  useEffect,
  useRef,
} from "react";
import {
  LayoutGrid,
  ChartColumn,
  Users,
  Contact,
  Activity,
  Settings,
  CalendarDays,
  ChevronDown,
  Download,
  ArrowRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  ChevronLeft,
  Search,
  Sun,
  Moon,
  Monitor,
  PanelLeft,
  LogOut,
  X,
  UserPlus,
  Repeat,
  UserMinus,
  AudioLines,
  Triangle,
  Layers,
  Box,
  Orbit,
  Command,
  Check,
} from "lucide-react";
import { motion, MotionConfig } from "motion/react";
import {
  report,
  price,
  segments,
  titles,
  Report,
  usd,
  num,
  iso,
  label,
  period,
  plans,
  metrics,
  time,
  download,
  fmt,
} from "./data";
import { hosted, logout } from "./repository";
import { Stats, Trend, Mix } from "./charts";
import { Manage, type Save } from "./manage";
import {
  Provider,
  useSpace,
  WorkspaceSettings,
  Switcher,
  Team,
} from "./workspaces";
const pages = [
  "Overview",
  "Analytics",
  "Customers",
  "Activity",
  "Team",
  "Settings",
  "Reports",
];
const icons = [
  LayoutGrid,
  ChartColumn,
  Users,
  Activity,
  Contact,
  Settings,
  FileChartColumn,
];
const subscribe = (fn: () => void) => {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
};
const current = () =>
  Math.max(
    0,
    pages.findIndex((n) => n.toLowerCase() === location.hash.slice(1)),
  );
const themes = ["Dark", "Light", "System"];
const presets = [7, 30, 90];
const marks = [AudioLines, Triangle, Layers, Box, Orbit, Command];
const colors = [
  "#9572fa",
  "#4289ea",
  "#14887b",
  "#c86239",
  "#7365d9",
  "#247386",
];

function Calendar({
  r,
  setRange,
  close,
}: {
  r: Report;
  setRange: (range: [number, number]) => void;
  close: () => void;
}) {
  const [s, setStart] = useState(r.s),
    [e, setEnd] = useState(r.e);
  const day = (v: string) => (Date.parse(v) - Date.parse(iso(0))) / 86400000;
  function apply(a: number, b: number) {
    setRange([a, b]);
    close();
  }
  return (
    <div className="popover calendar">
      {presets.map((n) => (
        <button key={n} onClick={() => apply(1 - n, 0)}>
          Last {n} days {r.s === 1 - n && r.e === 0 && <Check size={16} />}
        </button>
      ))}
      <hr />
      <label>
        From
        <input
          aria-label="From"
          type="date"
          value={isFinite(s) ? iso(s) : ""}
          min={iso(-179)}
          max={iso(-1)}
          onChange={(x) => setStart(day(x.target.value))}
        />
      </label>
      <label>
        To
        <input
          aria-label="To"
          type="date"
          value={isFinite(e) ? iso(e) : ""}
          min={iso(-178)}
          max={iso(0)}
          onChange={(x) => setEnd(day(x.target.value))}
        />
      </label>
      <small>Select 2–180 days ending by {label(0, true)}.</small>
      <button
        className="primary control"
        disabled={!(s >= -179 && s < e && e <= 0)}
        onClick={() => apply(s, e)}
      >
        Apply dates
      </button>
    </div>
  );
}
function Header({ page }: { page: number }) {
  const { w } = useSpace(),
    member = w.team[w.acting];
  const [mini, toggle] = useState(false);
  const initials = member.name
    .split(/\s+/)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <header className={mini ? "mini" : ""}>
      <div className="frame row">
        <a href="#overview" aria-label="NEXORA" className="brand">
          <svg viewBox="0 0 36 32" width="34" fill="currentColor">
            <path d="M0 30 8 2h8L8 30zm11 0 6-21 8 14-2 7zm10-28h8l-4 14-6-10zm5 28 8-28h2l-8 28z" />
          </svg>
          <span>NEXORA</span>
        </a>
        <button
          className="collapseNav"
          aria-label={mini ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!mini}
          onClick={() => toggle(!mini)}
        >
          <PanelLeft size={18} />
        </button>
        <Switcher />
        <nav>
          {pages.map((n, i) => {
            const Icon = icons[i];
            return (
              <a
                key={n}
                title={n}
                aria-label={n}
                aria-current={i === page ? "page" : undefined}
                href={"#" + n.toLowerCase()}
              >
                <Icon size={17} />
                <span>{n}</span>
              </a>
            );
          })}
        </nav>
        <div className="profile">
          <a href="#settings" title={member.name + " · " + member.role}>
            <b>{initials}</b>{" "}
            <span>
              {member.name} <small>{member.role}</small>
            </span>
            <i className="sr-only">Profile settings</i>
          </a>
          {hosted && (
            <button
              onClick={logout}
              className="signout"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={17} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
function Pager({
  offset,
  total,
  move,
}: {
  offset: number;
  total: number;
  move: (n: number) => void;
}) {
  return total > 10 ? (
    <div className="pager row">
      <span>
        {num(offset + 1)}–{num(Math.min(offset + 10, total))} of {num(total)}
      </span>
      <div className="flex gap-2">
        <button
          className="small control"
          disabled={!offset}
          aria-label="Previous page"
          onClick={() => move(offset - 10)}
        >
          <ChevronLeft />
        </button>
        <button
          aria-label="Next page"
          className="small control"
          disabled={offset + 10 >= total}
          onClick={() => move(offset + 10)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  ) : null;
}
type Customer = Report["clients"][number];
const fields = ["name", "plan", "status", "mrr", "revenue", "start"] as const;
const headings = ["Customer", "Plan", "Status", "MRR", "Revenue", "Joined"];
function Table({
  inspect,
  rows,
  compact,
  sort,
  order,
  change,
}: {
  inspect: (c: Customer) => void;
  rows: Customer[];
  compact: boolean;
  sort: number;
  order: number;
  change: (i: number) => void;
}) {
  return (
    <div className="tablewrap" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {headings.map((h, i) => {
              const Icon =
                sort !== i ? ArrowUpDown : order > 0 ? ArrowUp : ArrowDown;
              return compact && i === 4 ? null : (
                <th
                  key={h}
                  aria-sort={
                    !compact && sort === i
                      ? order > 0
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                >
                  {compact ? (
                    h
                  ) : (
                    <button onClick={() => change(i)}>
                      {h}
                      <Icon size={13} />
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const k = (c.id + 5) % 6,
              Logo = marks[k];
            return (
              <tr key={c.id}>
                <td>
                  <button
                    onClick={() => inspect(c)}
                    className="client flex items-center gap-2.5"
                  >
                    <span className="logo" style={{ background: colors[k] }}>
                      <Logo size={16} />
                    </span>
                    {c.name}
                  </button>
                </td>
                <td>{plans[c.plan]}</td>
                <td>
                  <span className={"status " + (!c.mrr ? "bad" : "")}>
                    {c.status}
                  </span>
                </td>
                <td>{usd(c.mrr)}</td>
                {!compact && <td>{usd(c.revenue)}</td>}
                <td>{label(c.start, true)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length && (
        <p className="empty">No matching customers for this period.</p>
      )}
    </div>
  );
}
function Timeline({
  events,
  compact,
}: {
  events: Report["events"];
  compact: boolean;
}) {
  return (
    <div className="timeline">
      {events.map(({ day, c, amount, type }, i) => {
        const leaving = type === titles.Cancel || type === titles.Archive;
        const Icon = leaving
          ? UserMinus
          : type === titles.Create
            ? UserPlus
            : Repeat;
        return (
          <div key={day + "-" + c.id + "-" + i}>
            {!compact && events[i - 1]?.day !== day && (
              <h3>{label(day, true)}</h3>
            )}
            <div className="event">
              <span
                className={
                  leaving ? "red" : type === titles.Create ? "green" : "gold"
                }
              >
                <Icon size={16} />
              </span>
              <div>
                <b>{type}</b>
                <p>
                  {c.name} · {plans[c.plan]}
                  {amount ? " · " + usd(amount) : ""}
                </p>
              </div>
              <time>
                {compact && day !== events[0].day && label(day) + " · "}
                {time(c)}
              </time>
            </div>
          </div>
        );
      })}
      {!events.length && (
        <p className="empty">No activity for these filters.</p>
      )}
    </div>
  );
}
function Preferences({ save }: { save: Save }) {
  const { admin, audit } = useSpace();
  const [theme, select] = useState(() =>
    typeof document === "undefined"
      ? "dark"
      : document.documentElement.dataset.theme || "dark",
  );
  return (
    <section className="panel preferences">
      <section>
        <h2>Appearance</h2>
        <p>Choose a theme for this browser.</p>
        <div className="flex flex-wrap gap-2">
          {themes.map((t, i) => {
            const Icon = [Moon, Sun, Monitor][i],
              key = t.toLowerCase();
            return (
              <button
                key={t}
                aria-pressed={theme === key}
                className="control"
                onClick={() => {
                  select(key);
                  document.documentElement.dataset.theme = key;
                  try {
                    localStorage.setItem("nexora-theme", key);
                  } catch {}
                }}
              >
                <Icon />
                {t}
              </button>
            );
          })}
        </div>
      </section>
      <section>
        <h2>Workspace</h2>
        <WorkspaceSettings />
        <p>
          Demo workspace with fictional data through {label(0, true)}. Times are
          UTC and all amounts are in USD.
        </p>
      </section>
      <section>
        <h2>{hosted ? "Workspace data" : "Demo data"}</h2>
        <p>
          {hosted
            ? "Changes are shared in nexora-dev."
            : "Changes stay in this browser."}{" "}
          Simulated transactions use November 30, 2026.
        </p>
        {admin ? (
          <Manage save={save} reset />
        ) : (
          <p>Only admins can reset workspace data.</p>
        )}
      </section>
      {admin && (hosted || !!audit?.length) && (
        <section>
          <h2>Audit log</h2>
          <p>Latest 30 workspace changes · UTC</p>
          {audit?.map((row) => (
            <div className="auditRow" key={row.id}>
              <b>{row.details.actor}</b> · {row.action}
              {row.details.count
                ? " · " + row.details.count + " customers"
                : ""}
              {row.details.role ? " · " + row.details.role : ""}
              <small>
                {new Date(row.occurred_at)
                  .toISOString()
                  .slice(0, 19)
                  .replace("T", " ")}
              </small>
            </div>
          ))}
          {!audit?.length && <p>No changes recorded.</p>}
        </section>
      )}
      <section>
        <h2>Metric definitions</h2>
        <p>
          Revenue includes subscription charges and one-time setup fees. Monthly
          recurring revenue (MRR) is the value of active subscriptions at period
          end. Plans renew every 30 days.
        </p>
        <p>
          Churn is the share of opening customers who became inactive and
          remained so during the period. Its change is in percentage points
          (pp). Comparisons use the preceding period of equal length.
        </p>
      </section>
    </section>
  );
}
export default function App() {
  return (
    <Provider>
      <Dashboard />
    </Provider>
  );
}
function Dashboard() {
  const { w, admin, exportable, save, remote, revision } = useSpace(),
    { log, seed } = w;
  const [mask, selectMetrics] = useState(15);
  const page = useSyncExternalStore(subscribe, current, () => 0);
  const [[s, e], setRange] = useState<[number, number]>([1 - w.days, 0]);

  const [filters, setFilters] = useState(["", "", "", ""]);
  function clear() {
    search("");
    move(0);
    setFilters(["", "", "", ""]);
  }
  async function persist(action: Parameters<Save>[0]) {
    await save(action);
    setDetail(null);
    scroll(0);
    choose("All events");
    if (!action || action.kind === "Create") {
      clear();
      setRange([1 - w.days, 0]);
    } else move(0);
  }
  const r = useMemo(
      () => report(s, e, log, seed, remote),
      [s, e, log, seed, remote],
    ),
    p = useMemo(
      () => report(2 * s - e - 1, s - 1, [], seed, remote),
      [s, e, seed, remote],
    );
  const [detail, setDetail] = useState<Customer | Report | null>(null);
  const [open, show] = useState(false),
    picker = useRef<HTMLDivElement>(null);
  const [query, search] = useState(""),
    [[sort, order], arrange] = useState([5, -1]),
    [offset, move] = useState(0),
    [logOffset, scroll] = useState(0),
    [filter, choose] = useState("All events"),
    [metric, setMetric] = useState(1);
  useEffect(() => {
    function outside(x: PointerEvent) {
      if (!picker.current?.contains(x.target as Node)) show(false);
    }
    function esc(x: KeyboardEvent) {
      if (
        x.key === "Escape" &&
        picker.current?.contains(document.activeElement)
      ) {
        show(false);
        picker.current.querySelector("button")?.focus();
      }
    }
    window.addEventListener("keydown", esc);
    window.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", esc);
      window.removeEventListener("pointerdown", outside);
    };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  const rows = useMemo(
    () =>
      page !== 2
        ? []
        : r.clients
            .filter(
              (c) =>
                (!filters[0] || plans[c.plan] === filters[0]) &&
                (!filters[1] || c.status === filters[1]) &&
                (!filters[2] || c.segment === filters[2]) &&
                (!filters[3] ||
                  (filters[3] === "New"
                    ? c.start >= s
                    : filters[3] === "Billed"
                      ? c.revenue > 0
                      : c.mrr >= 100)),
            )
            .filter((c) =>
              (
                c.name +
                " " +
                c.email +
                " " +
                c.segment +
                " " +
                plans[c.plan] +
                " " +
                c.status
              )
                .toLowerCase()
                .includes(query.toLowerCase().trim()),
            )
            .sort((a, b) => {
              const field = fields[sort],
                x = field === "plan" ? plans[a.plan] : a[field],
                y = field === "plan" ? plans[b.plan] : b[field];
              return (x > y ? 1 : x < y ? -1 : 0) * order;
            }),
    [page, r, sort, order, query, filters, s],
  );
  const drill = useCallback(
    (a: number, b: number) => setDetail(report(a, b, log, seed, remote)),
    [log, seed, remote],
  );
  function changePeriod(range: [number, number]) {
    setRange(range);
    move(0);
    scroll(0);
  }
  const events =
    page !== 3 || filter === "All events"
      ? r.events
      : r.events.filter((x) => x.type === filter);
  async function exportCSV() {
    if (!exportable) return;
    const name =
      w.name.replace(/[^a-z0-9-]/gi, "_") +
      "-" +
      pages[page] +
      "-" +
      iso(s) +
      "-" +
      iso(e);
    if (hosted) {
      try {
        const response = await fetch("/api/repository", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: w.id,
            revision,
            exportRequest: {
              mask,
              page,
              s,
              e,
              filter,
              ids: page === 2 ? rows.map((c) => c.id) : undefined,
            },
          }),
        });
        if (response.status === 401) return location.replace("/signin");
        if (!response.ok) throw Error();
        const link = document.createElement("a");
        link.href = URL.createObjectURL(await response.blob());
        link.download = "Nexora-" + name + ".csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1500);
      } catch {
        window.alert(
          "Report unavailable. Refresh the workspace and check your role.",
        );
      }
      return;
    }
    if (page === 6) return download(name, comparison(r, p, mask));
    if (page === 2)
      return download(name, [
        [...headings, "Segment", "Contact"],
        ...rows.map((c) => [
          c.name,
          plans[c.plan],
          c.status,
          c.mrr,
          c.revenue,
          iso(c.start),
          c.segment,
          c.email,
        ]),
      ]);
    if (page === 3)
      return download(name, [
        ["Date", "Time UTC", "Event", "Customer", "Plan", "USD"],
        ...events.map((x) => [
          iso(x.day),
          time(x.c),
          x.type,
          x.c.name,
          plans[x.c.plan],
          x.amount,
        ]),
      ]);
    download(name, [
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
    ]);
  }
  const compact = page === 0;
  const customerOffset = offset < rows.length ? offset : 0;
  const eventOffset = logOffset < events.length ? logOffset : 0;
  return (
    <MotionConfig reducedMotion="user">
      <Header page={page} />
      <main className="frame">
        <div className="toolbar row">
          <h1>{pages[page]}</h1>
          {(page < 4 || page === 6) && (
            <div className="actions">
              {page === 2 && admin && (
                <ImportCSV
                  done={() => {
                    clear();
                    changePeriod([1 - w.days, 0]);
                  }}
                />
              )}
              <div
                ref={picker}
                className="relative datePicker"
                onBlur={(e) => {
                  if (
                    e.relatedTarget &&
                    !e.currentTarget.contains(e.relatedTarget)
                  )
                    show(false);
                }}
              >
                <button
                  className="control"
                  aria-expanded={open}
                  onClick={() => show(!open)}
                >
                  <CalendarDays />
                  {period(s, e)}
                  <ChevronDown size={14} />
                </button>
                {open && (
                  <Calendar
                    r={r}
                    setRange={changePeriod}
                    close={() => {
                      show(false);
                      picker.current?.querySelector("button")?.focus();
                    }}
                  />
                )}
              </div>
              {exportable && (
                <button className="primary control" onClick={exportCSV}>
                  <Download />
                  Export<span> CSV</span>
                </button>
              )}
            </div>
          )}
        </div>
        <motion.div
          key={page}
          initial={{ opacity: 0.7, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.21 }}
          className="workspace"
        >
          {page < 2 && (
            <>
              {compact ? <Stats r={r} p={p} /> : <Movement r={r} p={p} />}
              {page === 1 && (
                <div className="tabs">
                  {["Revenue", "MRR", "Customers"].map((m, i) => (
                    <button
                      key={m}
                      className="control"
                      aria-pressed={metric === i}
                      onClick={() => setMetric(i)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
              <div className="columns">
                <Trend
                  drill={drill}
                  r={r}
                  p={p}
                  metric={compact ? 0 : metric}
                />
                {compact ? (
                  <Mix r={r} />
                ) : (
                  <Segments
                    r={r}
                    openPlan={(name) => {
                      search("");
                      setFilters([name, "Active", "", ""]);
                      move(0);
                      location.hash = "customers";
                    }}
                  />
                )}
              </div>
            </>
          )}
          {page === 1 && (
            <>
              <Cohorts r={r} />
              <section className="panel">
                <h2>Period comparison</h2>
                <div className="tablewrap" tabIndex={0}>
                  <table>
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th>{period(s, e)}</th>
                        <th>{period(p.s, p.e)}</th>
                        <th>Difference</th>
                      </tr>
                    </thead>
                    <tbody>
                      {metrics.map((m, i) => {
                        const diff = r.values[i] - p.values[i];
                        return (
                          <tr key={m}>
                            <td>{m}</td>
                            <td>{fmt(r.values[i], i)}</td>
                            <td>{fmt(p.values[i], i)}</td>
                            <td>
                              {diff < 0 ? "−" : "+"}
                              {i === 3
                                ? num(Math.abs(diff)) + " pp"
                                : fmt(Math.abs(diff), i)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
          {page === 6 ? (
            <Reports
              r={r}
              p={p}
              mask={mask}
              select={selectMetrics}
              range={changePeriod}
            />
          ) : page === 4 ? (
            <Team />
          ) : page === 5 ? (
            <Preferences save={persist} />
          ) : (
            page !== 1 && (
              <div className={compact ? "columns" : "grid min-w-0"}>
                {(compact || page === 2) && (
                  <section className="panel list">
                    <div className="row">
                      <h2>
                        {compact ? "Recent customers" : "Customer directory"}
                      </h2>
                      {compact ? (
                        <a href="#customers">
                          View all <ArrowRight />
                        </a>
                      ) : (
                        <label className="search">
                          <Search size={16} />
                          <input
                            type="search"
                            aria-label="Search customers"
                            placeholder="Search company or email"
                            value={query}
                            onChange={(x) => {
                              search(x.target.value);
                              move(0);
                            }}
                          />
                        </label>
                      )}
                    </div>
                    {!compact && (
                      <>
                        <div className="filters">
                          {[
                            plans,
                            ["Active", "Churned", "Archived"],
                            segments,
                            ["New", "Billed", "MRR ≥ $100"],
                          ].map((list, i) => {
                            const name = [
                              "All plans",
                              "All statuses",
                              "All segments",
                              "All customers",
                            ][i];
                            return (
                              <select
                                key={i}
                                aria-label={name}
                                value={filters[i]}
                                onChange={(e) => {
                                  move(0);
                                  setFilters(
                                    filters.map((v, k) =>
                                      i === k ? e.target.value : v,
                                    ),
                                  );
                                }}
                              >
                                <option value="">{name}</option>
                                {list.map((t) => (
                                  <option key={t}>{t}</option>
                                ))}
                              </select>
                            );
                          })}
                          <button className="control small" onClick={clear}>
                            Clear
                          </button>
                          <span aria-live="polite">
                            {num(rows.length)} matches
                          </span>
                          {!admin ? null : e === 0 ? (
                            <Manage
                              key={r.accounts.length}
                              save={persist}
                              nextId={r.accounts.length}
                            />
                          ) : (
                            <button
                              className="control"
                              onClick={() => {
                                changePeriod([1 - w.days, 0]);
                              }}
                            >
                              Manage latest data
                            </button>
                          )}
                        </div>
                      </>
                    )}
                    <Table
                      inspect={setDetail}
                      rows={
                        compact
                          ? r.clients.filter((c) => c.start >= s).slice(0, 5)
                          : rows.slice(customerOffset, customerOffset + 10)
                      }
                      compact={compact}
                      sort={sort}
                      order={order}
                      change={(i) => {
                        arrange([i, i === sort ? -order : 1]);
                        move(0);
                      }}
                    />
                    {!compact && (
                      <Pager
                        offset={customerOffset}
                        total={rows.length}
                        move={move}
                      />
                    )}
                  </section>
                )}
                {(compact || page === 3) && (
                  <section className="panel list">
                    <div className="row">
                      <h2>
                        {compact ? "Recent activity" : "Activity timeline"}
                      </h2>
                      {compact ? (
                        <a href="#activity">
                          View all <ArrowRight />
                        </a>
                      ) : (
                        <label className="control small">
                          {filter}
                          <ChevronDown />
                          <select
                            aria-label="Event type"
                            value={filter}
                            onChange={(x) => {
                              choose(x.target.value);
                              scroll(0);
                            }}
                          >
                            {[
                              "All events",
                              "New subscription",
                              "Subscription renewed",
                              "Subscription canceled",
                              titles.Upgrade,
                              titles.Downgrade,
                              titles.Edit,
                              titles.Reactivate,
                              titles.Archive,
                              titles.Restore,
                            ].map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                    {!compact && (
                      <div className="summary" aria-live="polite">
                        <b>{num(events.length)} events</b>
                        {[
                          "New subscription",
                          "Subscription renewed",
                          "Subscription canceled",
                        ].map((t, i) => (
                          <span key={t}>
                            {["New", "Renewals", "Canceled"][i]}{" "}
                            <b>
                              {num(events.filter((x) => x.type === t).length)}
                            </b>
                          </span>
                        ))}
                        <b>
                          {usd(events.reduce((a, v) => a + v.amount, 0))} billed
                        </b>
                      </div>
                    )}
                    <Timeline
                      events={
                        compact
                          ? r.events.slice(0, 5)
                          : events.slice(eventOffset, eventOffset + 10)
                      }
                      compact={compact}
                    />
                    {!compact && (
                      <Pager
                        offset={eventOffset}
                        total={events.length}
                        move={scroll}
                      />
                    )}
                  </section>
                )}
              </div>
            )
          )}
        </motion.div>
      </main>
      {detail && (
        <Drawer
          save={persist}
          detail={detail}
          r={r}
          close={() => setDetail(null)}
        />
      )}
    </MotionConfig>
  );
}

function Movement({ r, p }: { r: Report; p: Report }) {
  const add = r.clients.reduce(
    (sum, c) => sum + Math.max(0, c.mrr - c.opening),
    0,
  );
  const lost = r.clients.reduce(
    (sum, c) => sum + Math.max(0, c.opening - c.mrr),
    0,
  );
  const net = add - lost;
  return (
    <section className="panel movement">
      <h2>MRR movement</h2>
      <dl>
        {[
          "Opening MRR",
          "Gained MRR",
          "Lost MRR",
          "Net movement",
          "Closing MRR",
        ].map((name, i) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd
              className={
                i === 2 || (i === 3 && net < 0)
                  ? "red"
                  : i === 1 || i === 3
                    ? "green"
                    : ""
              }
            >
              {["", "+", "−", net < 0 ? "−" : "+", ""][i]}
              {usd([p.values[1], add, lost, Math.abs(net), r.values[1]][i])}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
function Segments({
  r,
  openPlan,
}: {
  r: Report;
  openPlan: (name: string) => void;
}) {
  return (
    <section className="panel segments">
      <h2>Customer segments</h2>
      <p>
        {num(r.values[2])} active · {label(r.e, true)}
      </p>
      {plans.map((name, i) => {
        const count = r.clients.filter((c) => c.mrr && c.plan === i).length,
          share = (count * 100) / (r.values[2] || 1);
        return (
          <button key={name} onClick={() => openPlan(name)}>
            <span className="row">
              <b>{name}</b>
              {num(count)} · {share.toFixed(1)}%
            </span>
            <span className="bar">
              <i
                style={{
                  width: share + "%",
                  background: "var(--plan" + i + ")",
                }}
              />
            </span>
            <span className="row">
              {usd(count * price[i])} MRR <ArrowRight size={15} />
            </span>
          </button>
        );
      })}
    </section>
  );
}
function Cohorts({ r }: { r: Report }) {
  const cycles = [0, 1, 2, 3, 4, 5];
  return (
    <section className="panel cohorts">
      <h2>Retention cohorts</h2>
      <p>
        Customers retained after each 30-day renewal · through{" "}
        {label(r.e, true)}
      </p>
      <div className="tablewrap" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>Joined</th>
              <th>Customers</th>
              {cycles.map((n) => (
                <th key={n}>Day {30 * n}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cycles.map((i) => {
              const end = r.e - (5 - i) * 30,
                start = end - 29,
                group = r.accounts.filter(
                  (c) => c.start >= start && c.start <= end,
                );
              return (
                <tr key={i}>
                  <td>
                    {label(start)} – {label(end)}
                  </td>
                  <td>{group.length}</td>
                  {cycles.map((n) => {
                    const pct =
                      (100 *
                        group.filter(
                          (c) =>
                            n === 0 ||
                            (c.start + 30 * n === 0
                              ? c.end
                              : (r.original[c.id]?.end ?? c.end)) >
                              c.start + 30 * n,
                        ).length) /
                      group.length;
                    return (
                      <td key={n}>
                        {!group.length || n > 5 - i ? (
                          "—"
                        ) : (
                          <span
                            style={{
                              background:
                                "color-mix(in srgb,var(--amber) " +
                                Math.min(38, Math.max(6, (pct - 80) * 1.9)) +
                                "%,transparent)",
                            }}
                          >
                            {num(+pct.toFixed(1))}%
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
function Drawer({
  save,
  detail,
  r,
  close,
}: {
  save: Save;
  detail: Customer | Report;
  r: Report;
  close: () => void;
}) {
  const { admin } = useSpace();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const c = "id" in detail ? detail : null;
  const slice = "days" in detail ? detail : r;
  return (
    <dialog
      ref={ref}
      aria-labelledby="drawerHeading"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="row">
          <h2 id="drawerHeading">{c ? c.name : "Period details"}</h2>
          <button
            className="control small"
            aria-label="Close details"
            onClick={close}
          >
            <X />
          </button>
        </div>
        <p>{period(slice.s, slice.e)}</p>
        {c ? (
          <dl>
            {["Plan", "Status", "Joined", "MRR", "Revenue"].map((m, i) => (
              <div className="row" key={m}>
                <dt>{m}</dt>
                <dd>
                  {
                    [
                      plans[c.plan],
                      c.status,
                      label(c.start, true),
                      usd(c.mrr),
                      usd(c.revenue),
                    ][i]
                  }
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <dl>
            {metrics.map((m, i) => (
              <div className="row" key={m}>
                <dt>{m}</dt>
                <dd>{fmt(slice.values[i], i)}</dd>
              </div>
            ))}
          </dl>
        )}
        {c &&
          (!admin ? (
            <p>
              {c.email} · {c.segment} · Read only
            </p>
          ) : r.e === 0 ? (
            <Manage customer={c} save={save} />
          ) : (
            <p>
              Historical snapshot · select a period ending Nov 30 to manage this
              account.
            </p>
          ))}
        <h2>Subscription activity</h2>
        <Timeline
          compact={false}
          events={slice.events.filter((x) => !c || x.c.id === c.id)}
        />
      </section>
    </dialog>
  );
}
