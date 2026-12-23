"use client";

import { formatDate, formatMoney } from "@/lib/money";
import { LineChart } from "./line-chart";

export function PriceHistory({ points, currency }: { points: { date: string; price: number }[]; currency: string }) {
  const money = (v: number) => formatMoney(v, currency, v < 1000 ? 2 : 0);
  const first = points[0];
  const last = points[points.length - 1];
  const change = ((last.price - first.price) / first.price) * 100;
  return (
    <>
      <p>
        On {formatDate(first.date)} it was {money(first.price)}. On {formatDate(last.date)} it was {money(last.price)}
        {first.price > 0 && `, so ${Math.abs(change).toFixed(0)}% ${change >= 0 ? "higher" : "lower"}`}.
      </p>
      <LineChart
        title={`From ${money(first.price)} on ${formatDate(first.date)} to ${money(last.price)} on ${formatDate(last.date)}`}
        labels={points.map((p) => new Date(`${p.date}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }))}
        positions={points.map((p) => Date.parse(p.date))}
        series={[{ key: "price", label: "Value", color: "#d6336c", values: points.map((p) => p.price) }]}
        format={money}
      />
      <details>
        <summary>See the numbers in a table</summary>
        <div className="scroll">
          <table>
            <tbody>
              {points.map((p) => (
                <tr key={p.date}>
                  <th scope="row">{formatDate(p.date)}</th>
                  <td>{money(p.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
