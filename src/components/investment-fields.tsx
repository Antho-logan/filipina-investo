"use client";

import { useId, useState } from "react";
import { KIND_IDS, KINDS, type KindId } from "@/lib/kinds";
import type { InvestmentInput } from "@/lib/store";

const show = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : n.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 12 });

const HAS_CODE: KindId[] = ["ph_stock", "foreign_stock", "crypto"];
const HAS_UNITS: KindId[] = [...HAS_CODE, "uitf", "mutual_fund", "vul_insurance", "other"];
const HAS_RATE: KindId[] = ["bond", "time_deposit", "mp2", "cash", "other"];

/** The questions change with the kind of investment, so nobody sees a box they do not need. */
export function InvestmentFields({ start, prefix = "", today }: { start: Partial<InvestmentInput>; prefix?: string; today: string }) {
  const [kind, setKind] = useState<KindId>(start.kind ?? "ph_stock");
  const id = useId();
  const field = (key: keyof InvestmentInput, label: string, value: string, extra: Partial<React.ComponentProps<"input">> = {}, hint?: string) => (
    <div className="field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input id={`${id}-${key}`} name={prefix + key} defaultValue={value} autoComplete="off" {...extra} />
      {hint && <span className="fine">{hint}</span>}
    </div>
  );
  const number = { inputMode: "decimal" as const };
  return (
    <div className="fields">
      {field("name", "Name", start.name ?? "", { required: true, maxLength: 120 })}
      <div className="field">
        <label htmlFor={`${id}-kind`}>What is it?</label>
        <select id={`${id}-kind`} name={`${prefix}kind`} value={kind} onChange={(e) => setKind(e.target.value as KindId)}>
          {KIND_IDS.map((k) => (
            <option key={k} value={k}>
              {KINDS[k].label}
            </option>
          ))}
        </select>
        <span className="fine">{KINDS[kind].short}</span>
      </div>
      {HAS_CODE.includes(kind) &&
        field("ticker", kind === "crypto" ? "Coin code" : "Stock code", start.ticker ?? "", { maxLength: 15 }, kind === "ph_stock" ? "Like BDO or JFC. This gets you live prices." : kind === "crypto" ? "Like BTC or ETH." : "Like AAPL or VOO.")}
      {HAS_UNITS.includes(kind) && field("units", "How many you own", show(start.units), number, "Shares, units or coins")}
      {field("invested", "Money you put in", show(start.invested), number)}
      {field("value", "Worth now", show(start.value), number, HAS_CODE.includes(kind) ? "With a code and how many you own, the live price is used instead" : "The total on your newest paper")}
      {field("currency", "Currency", start.currency ?? "PHP", { maxLength: 3 })}
      {HAS_RATE.includes(kind) && field("rate", "Yearly rate (%)", show(start.rate), number, "Before tax")}
      {HAS_RATE.includes(kind) && field("maturityDate", "End date", start.maturityDate ?? "", { type: "date" })}
      {field("valueDate", "Date of these numbers", start.valueDate ?? today, { type: "date", max: today })}
      {field("institution", "Where is it?", start.institution ?? "", { maxLength: 120 }, "Bank, broker or company")}
      <input type="hidden" name={`${prefix}note`} value={start.note ?? ""} />
    </div>
  );
}
