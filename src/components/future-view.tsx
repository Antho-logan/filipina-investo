"use client";

import { useState } from "react";
import { blendedRates, formatMoney, formatPercent, futurePath, type Slice } from "@/lib/money";
import { LineChart } from "./line-chart";

const SPANS = [1, 3, 5, 10, 20];
const CASES = [
  { key: "rough", label: "Rough", color: "#d6336c", line: "If things go badly" },
  { key: "middle", label: "So-so", color: "#7a4fd0", line: "If things go okay" },
  { key: "sunny", label: "Sunny", color: "#1f8a5b", line: "If things go well" },
] as const;

export function FutureView({
  slices,
  inflation,
  allowMonthly = true,
}: {
  slices: Slice[];
  inflation: { average: number; years: number } | null;
  allowMonthly?: boolean;
}) {
  const [years, setYears] = useState(5);
  const [monthly, setMonthly] = useState(0);
  const [real, setReal] = useState(false);
  const path = futurePath(slices, monthly, years, real && inflation ? inflation.average : 0);
  const end = path[path.length - 1];
  const rates = blendedRates(slices);

  return (
    <div className="future">
      <div className="controls">
        <fieldset>
          <legend>How far ahead?</legend>
          <div className="chips">
            {SPANS.map((n) => (
              <label key={n} className="chip">
                <input type="radio" name="years" checked={years === n} onChange={() => setYears(n)} />
                <span>{n === 1 ? "1 year" : `${n} years`}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {allowMonthly && (
          <div className="slider">
            <label htmlFor="monthly">
              Add every month: <strong>{formatMoney(monthly)}</strong>
            </label>
            <input id="monthly" type="range" min={0} max={20000} step={500} value={monthly} onChange={(e) => setMonthly(Number(e.target.value))} />
          </div>
        )}
        {inflation && (
          <label className="switch">
            <input type="checkbox" checked={real} onChange={(e) => setReal(e.target.checked)} />
            <span>Show what it could buy at today&apos;s prices</span>
          </label>
        )}
      </div>

      <div className="cases">
        {CASES.map((c) => (
          <div key={c.key} className="case">
            <span className="case-name">
              <i style={{ background: c.color }} />
              {c.label}
            </span>
            <strong className="money">{formatMoney(end[c.key])}</strong>
            <span className="fine">
              {c.line}, about {formatPercent(rates[c.key])} a year
            </span>
          </div>
        ))}
      </div>

      <LineChart
        title={`Three what-if paths over ${years} years, from ${formatMoney(path[0].middle)} today`}
        labels={path.map((p) => (p.year === 0 ? "Now" : `Year ${p.year}`))}
        series={[
          ...CASES.map((c) => ({ key: c.key, label: c.label, color: c.color, values: path.map((p) => p[c.key]) })),
          { key: "putIn", label: monthly > 0 ? "Today + what you add" : "Today's amount", color: "#8d6a7b", dashed: true, values: path.map((p) => p.putIn) },
        ]}
        format={(v) => formatMoney(v)}
      />
      <p className="fine">
        The dashed line is what you have today{monthly > 0 ? " plus what you add" : ""}, with no growth.
        {real && inflation && ` Prices are assumed to rise ${formatPercent(inflation.average)} a year, the Philippine average over the last ${inflation.years} years.`}
      </p>
      <details>
        <summary>See the numbers in a table</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Year</th>
                {CASES.map((c) => (
                  <th key={c.key} scope="col">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {path.map((p) => (
                <tr key={p.year}>
                  <th scope="row">{p.year === 0 ? "Now" : p.year}</th>
                  {CASES.map((c) => (
                    <td key={c.key}>{formatMoney(p[c.key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
