"use client";

import { useId } from "react";
import { addMoney, updateNumbers } from "@/app/actions";
import { ActionForm } from "./action-form";

const plain = (n: number) => n.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 12 });

interface PartField {
  name: string;
  amount: number;
  unit: string | null;
}

export function NumbersForm({ investment, currency, parts, units, today }: { investment: string; currency: string; parts: PartField[]; units: number | null; today: string }) {
  const id = useId();
  return (
    <ActionForm key={today} action={updateNumbers} submit="Save new numbers" busy="Saving…" className="stack">
      <input type="hidden" name="id" value={investment} />
      <div className="fields">
        {parts.length === 0 && units !== null ? (
          <div className="field">
            <label htmlFor={`${id}-units`}>How many do you own now?</label>
            <input id={`${id}-units`} name="units" inputMode="decimal" autoComplete="off" defaultValue={plain(units)} required />
            <span className="fine">The app looks up the price itself</span>
          </div>
        ) : parts.length === 0 ? (
          <div className="field">
            <label htmlFor={`${id}-value`}>What does it say now? ({currency})</label>
            <input id={`${id}-value`} name="value" inputMode="decimal" autoComplete="off" required />
          </div>
        ) : (
          parts.map((part, i) => (
            <div className="field" key={part.name}>
              <label htmlFor={`${id}-${i}`}>
                {part.name} ({part.unit ?? currency})
              </label>
              <input id={`${id}-${i}`} name={`part.${i}`} inputMode="decimal" autoComplete="off" defaultValue={plain(part.amount)} required />
            </div>
          ))
        )}
        <div className="field">
          <label htmlFor={`${id}-date`}>On which day?</label>
          <input id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required />
        </div>
      </div>
    </ActionForm>
  );
}

export function MoneyForm({ investment, currency, bill, hint, today }: { investment: string; currency: string; bill: string | null; hint: string; today: string }) {
  const id = useId();
  return (
    <ActionForm action={addMoney} submit="Save payment" busy="Saving…" className="stack">
      <input type="hidden" name="id" value={investment} />
      <div className="fields">
        <div className="field">
          <label htmlFor={`${id}-added`}>How much did you put in? ({currency})</label>
          <input id={`${id}-added`} name="added" inputMode="decimal" autoComplete="off" required />
          <span className="fine">{hint}</span>
        </div>
        <div className="field">
          <label htmlFor={`${id}-date`}>On which day?</label>
          <input id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required />
        </div>
      </div>
      {bill && (
        <label className="switch">
          <input type="checkbox" name="paidBill" />
          <span>This pays the bill of {bill}</span>
        </label>
      )}
    </ActionForm>
  );
}
