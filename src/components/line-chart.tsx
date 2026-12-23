"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";

export interface Series {
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
  values: number[];
}

const W = 720;
const H = 300;
const PAD = { left: 76, right: 16, top: 16, bottom: 34 };

function niceTicks(low: number, high: number): number[] {
  const span = high - low || Math.abs(high) || 1;
  const raw = span / 4;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let t = Math.floor(low / step) * step; t < high + step; t += step) ticks.push(t);
  return ticks;
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export function LineChart({
  labels,
  positions,
  series,
  format,
  title,
}: {
  labels: string[];
  /** Where each point sits on the x axis; evenly spaced when left out. */
  positions?: number[];
  series: Series[];
  format: (value: number) => string;
  title: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();
  const all = series.flatMap((s) => s.values);
  const ticks = niceTicks(Math.min(...all), Math.max(...all));
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const spots = positions ?? labels.map((_, i) => i);
  const first = spots[0];
  const reach = spots[spots.length - 1] - first || 1;
  // Rounded, because server and browser can differ in the last digit.
  const round = (n: number) => Math.round(n * 10) / 10;
  const x = (i: number) => round(PAD.left + ((spots[i] - first) / reach) * (W - PAD.left - PAD.right));
  const y = (v: number) => round(PAD.top + (1 - (v - low) / (high - low || 1)) * (H - PAD.top - PAD.bottom));
  const every = Math.ceil(labels.length / 6);

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < labels.length; i++) if (Math.abs(x(i) - at) < Math.abs(x(best) - at)) best = i;
    setActive(best);
  };
  const keys = (event: KeyboardEvent) => {
    const move = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!move) return;
    event.preventDefault();
    setActive((now) => Math.min(labels.length - 1, Math.max(0, (now ?? (move > 0 ? -1 : labels.length)) + move)));
  };

  return (
    <div className="chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-labelledby={titleId}
        tabIndex={0}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={() => setActive(null)}
        onKeyDown={keys}
        onBlur={() => setActive(null)}
      >
        <title id={titleId}>{title}</title>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="grid" />
            <text x={PAD.left - 10} y={y(t) + 4} textAnchor="end">
              {compact.format(t)}
            </text>
          </g>
        ))}
        {labels.map((label, i) =>
          (labels.length - 1 - i) % every === 0 ? (
            <text key={label + i} x={x(i)} y={H - 10} textAnchor={i === labels.length - 1 ? "end" : i === 0 ? "start" : "middle"}>
              {label}
            </text>
          ) : null,
        )}
        {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={H - PAD.bottom} className="cross" />}
        {series.map((s) => (
          <polyline
            key={s.key}
            points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
            fill="none"
            stroke={s.color}
            strokeWidth={s.dashed ? 2 : 3}
            strokeDasharray={s.dashed ? "5 6" : undefined}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {active !== null &&
          series.map((s) => <circle key={s.key} cx={x(active)} cy={y(s.values[active])} r="6" fill={s.color} stroke="#fff" strokeWidth="2" />)}
      </svg>
      {active !== null && (
        <div className="tip" style={{ left: `${(x(active) / W) * 100}%` }} data-side={x(active) > W / 2 ? "left" : "right"}>
          <strong>{labels[active]}</strong>
          {series.map((s) => (
            <span key={s.key}>
              <i style={{ background: s.color }} /> {s.label} <b>{format(s.values[active])}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
