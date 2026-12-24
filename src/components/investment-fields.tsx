"use client";

import { useId, useState } from "react";
import { ACCESS, ACCESS_IDS, type Details } from "@/lib/details";
import { GROUP_IDS, GROUPS, KIND_IDS, KINDS, type KindId } from "@/lib/kinds";
import type { InvestmentInput } from "@/lib/store";

const show = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : n.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 12 });

const HAS_CODE: KindId[] = ["ph_stock", "foreign_stock", "crypto"];
const HAS_UNITS: KindId[] = [...HAS_CODE, "uitf", "mutual_fund", "vul_insurance", "other"];
const HAS_RATE: KindId[] = ["bond", "time_deposit", "mp2", "pagibig", "sss", "cash", "other"];
const HAS_END: KindId[] = ["bond", "time_deposit", "mp2", "other"];

/** The questions change with the kind of investment, so nobody sees a box they do not need. */
export function InvestmentFields({ start, prefix = "", today }: { start: Partial<InvestmentInput>; prefix?: string; today: string }) {
  const [kind, setKind] = useState<KindId>(start.kind ?? "ph_stock");
  const id = useId();
  const extra = start.details;
  const field = (key: keyof InvestmentInput | keyof Details, label: string, value: string, attributes: Partial<React.ComponentProps<"input">> = {}, hint?: string) => (
    <div className="field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input id={`${id}-${key}`} name={prefix + key} defaultValue={value} autoComplete="off" {...attributes} />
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
          {GROUP_IDS.map((group) => (
            <optgroup key={group} label={GROUPS[group].label}>
              {KIND_IDS.filter((k) => KINDS[k].group === group).map((k) => (
                <option key={k} value={k}>
                  {KINDS[k].label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <span className="fine">{KINDS[kind].short}</span>
      </div>
      {HAS_CODE.includes(kind) &&
        field("ticker", kind === "crypto" ? "Coin code" : "Stock code", start.ticker ?? "", { maxLength: 15 }, kind === "ph_stock" ? "Like BDO or JFC. This gets you live prices." : kind === "crypto" ? "Like BTC or ETH." : "Like AAPL or VOO.")}
      {HAS_UNITS.includes(kind) && field("units", "How many you own", show(start.units), number, "Shares, units or coins")}
      {kind === "cash" ? <input type="hidden" name={`${prefix}invested`} value={show(start.invested)} /> : field("invested", "Money you put in", show(start.invested), number, "All of it together. Leave empty if you don't know")}
      {field("value", "Worth now", show(start.value), number, HAS_CODE.includes(kind) ? "With a code and how many you own, the live price is used instead" : "The total on your newest paper")}
      {field("currency", "Currency", start.currency ?? "PHP", { maxLength: 3 })}
      {HAS_RATE.includes(kind) && field("rate", "Yearly rate (%)", show(start.rate), number, KINDS[kind].yearlyDividend ? "The last yearly dividend" : "Before tax")}
      {HAS_END.includes(kind) && field("maturityDate", "End date", start.maturityDate ?? "", { type: "date" })}
      {field("valueDate", "Date of these numbers", start.valueDate ?? today, { type: "date", max: today })}
      {field("institution", "Where is it?", start.institution ?? "", { maxLength: 120 }, "Bank, broker or company")}
      <div className="field">
        <label htmlFor={`${id}-access`}>When can you take it out?</label>
        <select id={`${id}-access`} name={`${prefix}access`} defaultValue={extra?.access ?? (start.name ? "" : kind === "cash" ? "now" : "")}>
          <option value="">I have not looked yet</option>
          {ACCESS_IDS.map((a) => (
            <option key={a} value={a}>
              {ACCESS[a].label}
            </option>
          ))}
        </select>
      </div>
      <input type="hidden" name={`${prefix}accessNote`} value={extra?.accessNote ?? ""} />
      {(KINDS[kind].group === "insurance" || Boolean(extra?.dueDate)) && (
        <>
          {field("cover", "What the insurance pays out", show(extra?.cover), number, "Also called face amount")}
          {field("dueDate", "Next payment on", extra?.dueDate ?? "", { type: "date" })}
          {field("dueAmount", "Next payment amount", show(extra?.dueAmount), number)}
          <div className="field">
            <label htmlFor={`${id}-every`}>How often do you pay?</label>
            <select id={`${id}-every`} name={`${prefix}dueEvery`} defaultValue={extra?.dueEvery ?? (extra?.dueDate ? "" : 12)}>
              <option value="12">Every year</option>
              <option value="6">Every 6 months</option>
              <option value="3">Every 3 months</option>
              <option value="1">Every month</option>
              <option value="">Just once</option>
            </select>
          </div>
        </>
      )}
      <input type="hidden" name={`${prefix}note`} value={start.note ?? ""} />
    </div>
  );
}
