import { memo, useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  ResponsiveContainer,
  CartesianGrid,
  Tooltip,
  ReferenceDot,
  ReferenceLine,
} from "recharts";
import {
  CircleDollarSign,
  RefreshCw,
  Users,
  ChartNoAxesCombined,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { metrics, fmt, label, usd, num, plans, Report, period } from "./data";

type Pair = { r: Report; p: Report };
const icons = [CircleDollarSign, RefreshCw, Users, ChartNoAxesCombined];
export const Stats = memo(function Stats({ r, p }: Pair) {
  const daily = r.days.map((d) =>
    d.events.reduce(
      (sum, e) => sum + Number(e.type === "Subscription canceled"),
      0,
    ),
  );
  const cancellations: number[] = [];
  let rolling = 0;
  for (const [i, d] of r.days.entries()) {
    rolling += daily[i] - (daily[i - 7] ?? 0);
    cancellations.push((rolling * 100) / (d.active || 1));
  }
  return (
    <div className="stats">
      {metrics.map((m, i) => {
        const Icon = icons[i],
          v = r.values[i],
          old = p.values[i],
          change = i === 3 ? v - old : ((v - old) * 100) / (old || 1);
        const Arrow = change >= 0 ? ArrowUpRight : ArrowDownRight;
        const trend =
          i === 3
            ? cancellations
            : r.days.map((d) =>
                i === 0 ? d.revenue : i === 1 ? d.mrr : d.active,
              );
        const low = Math.min(...trend),
          span = Math.max(...trend) - low || 1;
        const points = trend.map((t, k) => [
          (k * 100) / (trend.length - 1),
          36 - ((t - low) * 31) / span,
        ]);
        const line = points.slice(1).reduce((path, [x, y], k) => {
          const [a, b] = points[k];
          return (
            path +
            " C" +
            (a + x) / 2 +
            " " +
            b +
            " " +
            (a + x) / 2 +
            " " +
            y +
            " " +
            x +
            " " +
            y
          );
        }, "M0 " + points[0][1]);
        return (
          <section
            key={m}
            className="panel metric"
            title={
              [
                "Billed subscriptions and setup fees",
                "Monthly recurring revenue at period end",
                "Paying customers at period end",
                "Share of opening customers lost. Sparkline shows recent cancellations per active customer.",
              ][i]
            }
          >
            <div className="flex items-center gap-2">
              <Icon size={17} />
              {m}
            </div>
            <strong>{fmt(v, i)}</strong>
            <div className="change">
              {!old && i !== 3 ? (
                <span>{v ? "New" : "—"}</span>
              ) : (
                <span className={change < 0 !== (i === 3) ? "bad" : ""}>
                  <Arrow size={14} />
                  <span className="sr-only">
                    {change < 0 ? "Down " : change > 0 ? "Up " : "Unchanged "}
                  </span>
                  {num(Math.abs(+change.toFixed(i === 3 ? 2 : 1)))}
                  {i === 3 ? " pp" : "%"}
                </span>
              )}{" "}
              vs prev. period
            </div>
            <svg
              aria-hidden
              className="spark"
              viewBox="0 0 100 45"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id={"spark" + i} x2="0" y2="1">
                  <stop stopColor="var(--amber)" stopOpacity=".3" />
                  <stop offset="1" stopColor="var(--amber)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={line + " L100 45 H0 Z"} fill={"url(#spark" + i + ")"} />
              <path
                d={line}
                stroke="var(--amber)"
                strokeWidth="1.6"
                vectorEffect="non-scaling-stroke"
                fill="none"
              />
            </svg>
          </section>
        );
      })}
    </div>
  );
});
export const Trend = memo(function Trend({
  r,
  p,
  metric = 0,
  drill,
}: Pair & { drill: (s: number, e: number) => void; metric?: number }) {
  const [weekly, setWeekly] = useState(false),
    [big, expand] = useState(false),
    [focus, setFocus] = useState<number | null>(null),
    [compare, toggle] = useState(true);
  const step = weekly && r.days.length >= 14 ? 7 : 1;
  const { data, lo, hi, ticks } = useMemo(() => {
    function series(t: Report) {
      return t.days
        .filter((_, i) => i % step === 0)
        .map((d, i) => {
          const block = t.days.slice(i * step, i * step + step),
            end = block.at(-1)!;
          return {
            name: label(d.day),
            range: label(d.day) + (step > 1 ? " – " + label(end.day) : ""),
            value:
              metric === 0
                ? block.reduce((s, b) => s + b.revenue, 0)
                : metric === 1
                  ? end.mrr
                  : end.active,
          };
        });
    }
    const prior = series(p),
      data = series(r).map((d, i) => ({ ...d, previous: prior[i].value }));
    const [min, max] = [
      Math.min(...data.flatMap((d) => [d.previous, d.value])),
      Math.max(...data.flatMap((d) => [d.previous, d.value])),
    ];
    const delta = Math.max(1, (max - min) / 4),
      base = 10 ** Math.floor(Math.log10(delta)),
      unit = Math.ceil(delta / base) * base;
    const lo = Math.max(0, Math.floor((min - unit * 0.2) / unit) * unit),
      hi = Math.ceil((max + unit * 0.35) / unit) * unit;
    const ticks = Array.from(
      { length: (hi - lo) / unit + 1 },
      (_, i) => lo + unit * i,
    );
    return { data, lo, hi, ticks };
  }, [r, p, metric, step]);
  const idx =
      focus !== null && data[focus]
        ? focus
        : Math.floor((data.length - 1) * 0.66),
    point = data[idx];
  function inspect(i: number) {
    if (!data[i]) return;
    const day = r.s + i * step;
    drill(day, Math.min(r.e, day + step - 1));
  }
  return (
    <section
      className={"panel trend " + (big ? "wide" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") expand(false);
      }}
    >
      <div className="row">
        <h2>
          {
            ["Revenue overview", "Recurring revenue", "Active customers"][
              metric
            ]
          }
        </h2>
        <div className="flex gap-2">
          {r.days.length >= 14 && (
            <label className="small control">
              {weekly ? "Weekly" : "Daily"}
              <ChevronDown size={14} />
              <select
                aria-label="Chart frequency"
                value={step}
                onChange={(e) => {
                  setWeekly(e.target.value === "7");
                  setFocus(null);
                }}
              >
                <option value="1">Daily</option>
                <option value="7">Weekly</option>
              </select>
            </label>
          )}
          <button
            className="small control"
            aria-label={big ? "Restore chart" : "Expand chart"}
            onClick={() => expand(!big)}
          >
            {big ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
      </div>
      <div className="legend">
        <span title={period(r.s, r.e)}>Current period</span>
        <button
          title={period(p.s, p.e)}
          aria-pressed={compare}
          onClick={() => toggle(!compare)}
        >
          Previous period
        </button>
      </div>
      <div
        className="plot"
        role="group"
        tabIndex={0}
        aria-label="Use arrow keys to inspect values and Enter for details"
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            inspect(idx);
          }
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            setFocus(
              Math.min(
                data.length - 1,
                Math.max(0, idx + (e.key === "ArrowLeft" ? -1 : 1)),
              ),
            );
          }
        }}
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          debounce={60}
        >
          <AreaChart
            data={data}
            accessibilityLayer={false}
            margin={{ left: 0, right: 18, top: 10, bottom: 0 }}
            onMouseMove={(e) => {
              if (e.activeTooltipIndex != null) setFocus(+e.activeTooltipIndex);
            }}
            onClick={(e) => {
              if (e.activeTooltipIndex != null) inspect(+e.activeTooltipIndex);
            }}
            onMouseLeave={() => setFocus(null)}
          >
            <defs>
              <linearGradient id="wash" x2="0" y2="1">
                <stop stopColor="var(--amber)" stopOpacity=".41" />
                <stop offset="1" stopColor="var(--amber)" stopOpacity=".01" />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              strokeDasharray="4 4"
              stroke="var(--line)"
            />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              minTickGap={28}
              tickMargin={12}
              height={34}
              interval="preserveStartEnd"
            />
            <YAxis
              width={52}
              domain={[lo, hi]}
              ticks={ticks}
              tickFormatter={(v) =>
                (metric === 2 ? "" : "$") +
                (v >= 1000 ? num(v / 1000) + "k" : v)
              }
              axisLine={false}
              tickLine={false}
              tickMargin={10}
            />
            <Tooltip content={() => null} cursor={false} />
            {compare && (
              <Area
                type="monotone"
                dataKey="previous"
                stroke="var(--dim)"
                strokeWidth={1.8}
                strokeDasharray="5 5"
                fill="none"
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            <Area
              type="monotone"
              dataKey="value"
              stroke="var(--amber)"
              strokeWidth={2.7}
              fill="url(#wash)"
              activeDot={false}
              isAnimationActive={false}
            />
            <ReferenceLine
              x={point.name}
              stroke="var(--amber)"
              strokeDasharray="3 4"
              strokeOpacity=".65"
            />
            <ReferenceDot
              x={point.name}
              y={point.value}
              r={5}
              fill="var(--amber)"
              stroke="var(--text)"
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
        <div className="overlay">
          <div
            className="tip"
            aria-live="polite"
            aria-atomic="true"
            style={{
              left: (idx / (data.length - 1)) * 100 + "%",
              top: ((hi - point.value) / (hi - lo)) * 100 + "%",
              transform:
                "translate(" +
                (idx / (data.length - 1) > 0.52
                  ? "calc(-100% - 14px)"
                  : "14px") +
                "," +
                ((hi - point.value) / (hi - lo) > 0.55 ? "-95%" : "-18%") +
                ")",
            }}
          >
            <div>{point.range} ↗</div>
            <b>{fmt(point.value, metric)}</b>
            {compare && <div>{fmt(point.previous, metric)} prev.</div>}
          </div>
        </div>
      </div>
    </section>
  );
});

export function Mix({ r }: { r: Report }) {
  const [hover, set] = useState(-1),
    [mode, modeSet] = useState(false);
  const values = mode
      ? plans.map(
          (_, i) => r.clients.filter((c) => c.plan === i && c.mrr).length,
        )
      : r.amounts,
    total = values.reduce((a, b) => a + b, 0);
  const format = mode ? num : usd;
  return (
    <section className="panel mix">
      <div className="row">
        <h2>{mode ? "Customers" : "Revenue"} by plan</h2>
        <label className="control small" title="Breakdown metric">
          <ChevronDown />
          <select
            aria-label="Plan breakdown"
            value={+mode}
            onChange={(e) => modeSet(e.target.value === "1")}
          >
            <option value="0">Revenue</option>
            <option value="1">Active customers</option>
          </select>
        </label>
      </div>
      <div className="plan-ring">
        <svg viewBox="0 0 200 200">
          {values.map((v, i) => {
            const start =
              (values.slice(0, i).reduce((a, b) => a + b, 0) / (total || 1)) *
              360;
            return (
              <circle
                key={i}
                cx="100"
                cy="100"
                r="84"
                pathLength={360}
                fill="none"
                stroke={"var(--plan" + i + ")"}
                strokeWidth={hover === i ? 27 : 22}
                strokeDasharray={
                  Math.max(0, (v / (total || 1)) * 360 - 3) + " 360"
                }
                transform={"rotate(" + (start - 89) + " 100 100)"}
                onMouseEnter={() => set(i)}
                onMouseLeave={() => set(-1)}
              />
            );
          })}
          <circle
            cx="100"
            cy="100"
            r="66"
            fill="none"
            stroke="var(--dim)"
            opacity=".6"
            strokeWidth="4"
            pathLength="120"
            strokeDasharray=".23 .77"
          />
        </svg>
        <div>
          {hover < 0 ? "Total" : plans[hover]}
          <strong>{format(hover < 0 ? total : values[hover])}</strong>
        </div>
      </div>
      {plans.map((name, i) => (
        <div
          key={name}
          className="breakdown"
          onMouseEnter={() => set(i)}
          onMouseLeave={() => set(-1)}
        >
          <i style={{ background: "var(--plan" + i + ")" }} />
          {name}
          <b>{format(values[i])}</b>
          <span>{((values[i] / (total || 1)) * 100).toFixed(1)}%</span>
        </div>
      ))}
    </section>
  );
}
