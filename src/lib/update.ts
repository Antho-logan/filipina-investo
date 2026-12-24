import { addMonths, noDetails, partsTotal, type Details } from "./details";
import { KINDS } from "./kinds";
import type { InvestmentInput } from "./store";

export interface Update {
  date: string;
  /** New total. Null when it was left empty. */
  value: number | null;
  /** For an investment with parts: coins for parts with a live price, money for the others. */
  parts: number[] | null;
  /** Today's price of one coin, for parts where we know it. */
  prices?: (number | null)[];
  /** How many you own, for one stock or coin with a live price. */
  units?: number | null;
  /** Money put in. */
  added: number | null;
  paidBill: boolean;
}

export type Applied = { input: InvestmentInput & { details: Details }; oldValue: number | null } | { error: string };

/**
 * Money that went in after the last known value. Until there is a newer value it is left
 * out of the comparison, or a fresh payment would look like a loss.
 */
export function paidSince(item: Pick<InvestmentInput, "valueDate" | "details">): number {
  return (item.details?.payments ?? []).reduce((sum, p) => (p.date > item.valueDate ? sum + p.amount : sum), 0);
}

/** A quick update: what it says now, and money that went in. `oldValue` is a value from before the latest one. */
export function applyUpdate(current: InvestmentInput, update: Update): Applied {
  const details: Details = structuredClone(current.details ?? noDetails());
  const older = update.date < current.valueDate;
  const added = update.added || null;
  let value = update.value;

  const countsUnits = (update.units ?? null) !== null || (update.parts !== null && details.parts.some((p) => p.ticker && p.units !== null));
  if (older && countsUnits) return { error: `Pick ${current.valueDate} or later. The app only knows today's prices.` };

  if (update.parts) {
    if (update.parts.length !== details.parts.length) return { error: "This investment changed. Reload the page." };
    const next = details.parts.map((part, i) => {
      const amount = update.parts![i];
      if (!part.ticker || part.units === null) return { ...part, value: amount };
      const price = update.prices?.[i] ?? (part.units > 0 ? part.value / part.units : 0);
      return { ...part, units: amount, value: Math.round(price * amount * 100) / 100 };
    });
    value = partsTotal(next);
    if (!older) details.parts = next;
  } else if (value !== null && !older && details.parts.length > 0) {
    details.parts = [];
  }
  if (value === null && added === null && !countsUnits) return { error: "Fill in what it says now, or the money you added." };
  if (update.paidBill && added === null) return { error: "Fill in how much you paid." };

  let invested = current.invested;
  if (added !== null) {
    if (current.kind !== "cash") {
      details.payments = [...details.payments, { date: update.date, amount: added }].sort((a, b) => b.date.localeCompare(a.date));
      if (invested !== null) invested += added;
    }
    // New money is part of the total straight away, except where fees come off first or units decide the value.
    if (value === null && !older && current.value !== null && !KINDS[current.kind].feesFirst && details.parts.length === 0) value = current.value + added;
  }
  if (update.paidBill && details.dueDate) {
    details.dueDate = details.dueEvery ? addMonths(details.dueDate, details.dueEvery) : null;
    if (!details.dueDate) details.dueAmount = null;
    details.dueNote = null;
  }
  const isNew = (value !== null || countsUnits) && !older;
  return {
    input: { ...current, invested, units: update.units ?? current.units, value: isNew && value !== null ? value : current.value, valueDate: isNew ? update.date : current.valueDate, details },
    oldValue: older ? value : null,
  };
}
