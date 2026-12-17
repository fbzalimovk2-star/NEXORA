"use client";
import {
  useMemo,
  useState,
  useSyncExternalStore,
  useEffect,
  useRef,
} from "react";
import {
  LayoutGrid,
  ChartColumn,
  Users,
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
  Bell,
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
import { Stats, Trend, Mix } from "./charts";
const pages = ["Overview", "Analytics", "Customers", "Activity", "Settings"];
const icons = [LayoutGrid, ChartColumn, Users, Activity, Settings];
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
  return (
    <header>
      <div className="frame row">
        <a href="#overview" className="brand">
          <svg viewBox="0 0 36 32" width="34" fill="currentColor">
            <path d="M0 30 8 2h8L8 30zm11 0 6-21 8 14-2 7zm10-28h8l-4 14-6-10zm5 28 8-28h2l-8 28z" />
          </svg>
          NEXORA
        </a>
        <nav>
          {pages.map((n, i) => {
            const Icon = icons[i];
            return (
              <a
                key={n}
                aria-current={i === page ? "page" : undefined}
                href={"#" + n.toLowerCase()}
              >
                <Icon size={17} />
                {n}
              </a>
            );
          })}
        </nav>
        <div className="profile">
          <a
            href="#activity"
            aria-label="Activity timeline"
            title="Activity timeline"
          >
            <Bell size={19} />
          </a>
          <a
            href="#settings"
            title="Alex Morgan · Settings"
            aria-label="Alex Morgan settings"
          >
            <b>AM</b>
            <ChevronDown size={15} />
          </a>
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
  rows,
  compact,
  sort,
  order,
  change,
}: {
  rows: Customer[];
  compact: boolean;
  sort: number;
  order: number;
  change: (i: number) => void;
}) {
  return (
    <div className="tablewrap">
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
                  <div className="flex items-center gap-2.5">
                    <span className="logo" style={{ background: colors[k] }}>
                      <Logo size={16} />
                    </span>
                    {c.name}
                  </div>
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
      {events.map(({ day, c, amount, type }) => {
        const Icon = !amount ? UserMinus : c.start === day ? UserPlus : Repeat;
        return (
          <div className="event" key={day + "-" + c.id}>
            <span
              className={!amount ? "red" : c.start === day ? "green" : "gold"}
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
              {(!compact || day !== events[0].day) && label(day) + " · "}
              {time(c)}
            </time>
          </div>
        );
      })}
      {!events.length && (
        <p className="empty">No activity for these filters.</p>
      )}
    </div>
  );
}
function Preferences() {
  const [theme, select] = useState(() =>
    typeof document === "undefined"
      ? "dark"
      : document.documentElement.dataset.theme || "dark",
  );
  return (
    <section className="panel preferences">
      <h2>Appearance</h2>
      <p>Choose a theme for this browser.</p>
      <div className="flex gap-2">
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
      <hr />
      <h2>Workspace</h2>
      <p>Alex Morgan · Administrator</p>
      <p>
        Demo workspace with fictional data through {label(0, true)}. Times are
        UTC and all amounts are in USD.
      </p>
      <hr />
      <h2>Metric definitions</h2>
      <p>
        Revenue includes subscription charges and one-time setup fees. Monthly
        recurring revenue (MRR) is the value of active subscriptions at period
        end. Plans renew every 30 days.
      </p>
      <p>
        Churn is the share of customers active at the start who canceled during
        the period. Its change is in percentage points (pp). Comparisons use the
        preceding period of equal length.
      </p>
    </section>
  );
}
export default function Dashboard() {
  const page = useSyncExternalStore(subscribe, current, () => 0);
  const [[s, e], setRange] = useState<[number, number]>([-29, 0]);
  const r = useMemo(() => report(s, e), [s, e]),
    p = useMemo(() => report(2 * s - e - 1, s - 1), [s, e]);
  const [open, show] = useState(false),
    picker = useRef<HTMLDivElement>(null);
  const [query, search] = useState(""),
    [[sort, order], arrange] = useState([5, -1]),
    [offset, move] = useState(0),
    [logOffset, scroll] = useState(0),
    [filter, choose] = useState("All events"),
    [metric, setMetric] = useState(0);
  useEffect(() => {
    function outside(x: PointerEvent) {
      if (!picker.current?.contains(x.target as Node)) show(false);
    }
    function esc(x: KeyboardEvent) {
      if (x.key === "Escape") show(false);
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
      r.clients
        .filter((c) =>
          (c.name + " " + plans[c.plan] + " " + c.status)
            .toLowerCase()
            .includes(query.toLowerCase().trim()),
        )
        .sort((a, b) => {
          const field = fields[sort],
            x = field === "plan" ? plans[a.plan] : a[field],
            y = field === "plan" ? plans[b.plan] : b[field];
          return (x > y ? 1 : x < y ? -1 : 0) * order;
        }),
    [r, sort, order, query],
  );
  const events =
    filter === "All events"
      ? r.events
      : r.events.filter((x) => x.type === filter);
  function exportCSV() {
    const name = pages[page] + "-" + iso(s) + "-" + iso(e);
    if (page === 2)
      return download(name, [
        headings,
        ...rows.map((c) => [
          c.name,
          plans[c.plan],
          c.status,
          c.mrr,
          c.revenue,
          iso(c.start),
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
  return (
    <MotionConfig reducedMotion="user">
      <Header page={page} />
      <main className="frame">
        <div className="toolbar row">
          <h1>{pages[page]}</h1>
          {page !== 4 && (
            <div className="actions">
              <div ref={picker} className="relative">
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
                    setRange={(range) => {
                      setRange(range);
                      move(0);
                      scroll(0);
                    }}
                    close={() => show(false)}
                  />
                )}
              </div>
              <button className="primary control" onClick={exportCSV}>
                <Download />
                Export<span> CSV</span>
              </button>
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
              <Stats r={r} p={p} />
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
                <Trend r={r} p={p} metric={compact ? 0 : metric} />
                <Mix r={r} />
              </div>
            </>
          )}
          {page === 1 && (
            <section className="panel">
              <h2>Period comparison</h2>
              <div className="tablewrap">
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
          )}
          {page === 4 ? (
            <Preferences />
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
                            placeholder="Search name, plan or status"
                            value={query}
                            onChange={(x) => {
                              search(x.target.value);
                              move(0);
                            }}
                          />
                        </label>
                      )}
                    </div>
                    <Table
                      rows={
                        compact
                          ? r.clients.filter((c) => c.start >= s).slice(0, 5)
                          : rows.slice(offset, offset + 10)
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
                      <Pager offset={offset} total={rows.length} move={move} />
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
                            ].map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                    <Timeline
                      events={
                        compact
                          ? r.events.slice(0, 5)
                          : events.slice(logOffset, logOffset + 10)
                      }
                      compact={compact}
                    />
                    {!compact && (
                      <Pager
                        offset={logOffset}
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
    </MotionConfig>
  );
}
