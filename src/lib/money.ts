import { KINDS, type KindId, type Rates } from "./kinds";

const INTEREST_TAX = 0.2;

export function formatMoney(amount: number, currency = "PHP", decimals?: number): string {
  const digits = decimals ?? (Math.abs(amount) < 100 && amount !== 0 ? 2 : 0);
  try {
    return new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(digits)}`;
  }
}

/**
 * Reads what people type: "₱1,234.50", "1.234,50" and "1234,5" all work.
 * Null means empty, undefined means it was not a number.
 */
export function readAmount(raw: unknown): number | null | undefined {
  let text = String(raw ?? "").replace(/[₱$€%\s]/g, "");
  if (text === "") return null;
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(text) || /^\d{1,3}(\.\d{3}){2,}$/.test(text)) text = text.replace(/\./g, "").replace(",", ".");
  else if (/^\d+,\d{1,2}$/.test(text)) text = text.replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)) text = text.replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(text)) return undefined;
  const value = Number(text);
  return value <= 1e13 ? value : undefined;
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

export function formatDate(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** A real calendar date written as YYYY-MM-DD, or null. */
export function cleanDate(value: string | null | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

/** Today's date in Manila. */
export function todayManila(now = new Date()): string {
  return new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

/**
 * Yearly what-if rates for one investment. When the paper states a fixed rate we use
 * that (minus the 20% tax on interest where it applies) instead of our own guesses.
 * Pag-IBIG and SSS set a new rate every year, so there it is only the middle case.
 */
export function ratesFor(kind: KindId, statedRate: number | null): Rates {
  const info = KINDS[kind];
  if (!info.fixedRate || statedRate === null) return info.rates;
  const net = info.interestTaxed ? statedRate * (1 - INTEREST_TAX) : statedRate;
  if (info.yearlyDividend) return { rough: Math.max(0, net - 2), middle: net, sunny: net + 1 };
  return { rough: net, middle: net, sunny: net };
}

export interface Slice {
  value: number;
  rates: Rates;
}

/** Average rate, weighted by how much money sits in each investment. */
export function blendedRates(slices: Slice[]): Rates {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  if (total <= 0) return KINDS.uitf.rates;
  const blend = (key: keyof Rates) => slices.reduce((sum, s) => sum + s.rates[key] * s.value, 0) / total;
  return { rough: blend("rough"), middle: blend("middle"), sunny: blend("sunny") };
}

export interface FuturePoint {
  year: number;
  putIn: number;
  rough: number;
  middle: number;
  sunny: number;
}

/** Value of a monthly deposit after n months at a yearly rate. */
function grownDeposits(monthly: number, ratePct: number, months: number): number {
  const m = Math.pow(1 + ratePct / 100, 1 / 12) - 1;
  if (Math.abs(m) < 1e-12) return monthly * months;
  return monthly * ((Math.pow(1 + m, months) - 1) / m);
}

/** What the deposits themselves are worth at today's prices, each shrunk from the month it went in. */
function depositsInTodaysMoney(monthly: number, inflationPct: number, months: number): number {
  let sum = 0;
  for (let month = 1; month <= months; month++) sum += monthly / Math.pow(1 + inflationPct / 100, month / 12);
  return sum;
}

/**
 * What-if path, one point per year. Each investment grows at its own rate; new monthly
 * money grows at the blended rate. Dividing by inflation gives "today's money".
 */
export function futurePath(slices: Slice[], monthly: number, years: number, inflationPct = 0): FuturePoint[] {
  const blended = blendedRates(slices);
  const start = slices.reduce((sum, s) => sum + s.value, 0);
  const points: FuturePoint[] = [];
  for (let year = 0; year <= years; year++) {
    const shrink = Math.pow(1 + inflationPct / 100, year);
    const at = (key: keyof Rates) =>
      (slices.reduce((sum, s) => sum + s.value * Math.pow(1 + s.rates[key] / 100, year), 0) +
        grownDeposits(monthly, blended[key], year * 12)) /
      shrink;
    points.push({
      year,
      putIn: start + depositsInTodaysMoney(monthly, inflationPct, year * 12),
      rough: at("rough"),
      middle: at("middle"),
      sunny: at("sunny"),
    });
  }
  return points;
}

export interface GainInput {
  value: number;
  invested: number | null;
}

/** Gain over only those investments where we know what was paid. */
export function gainOf(items: GainInput[]): { gain: number; invested: number; percent: number; missing: number } | null {
  const known = items.filter((i): i is { value: number; invested: number } => i.invested !== null && i.invested > 0);
  if (known.length === 0) return null;
  const invested = known.reduce((sum, i) => sum + i.invested, 0);
  const gain = known.reduce((sum, i) => sum + i.value, 0) - invested;
  return { gain, invested, percent: (gain / invested) * 100, missing: items.length - known.length };
}

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Finds the investment a new paper is talking about, so it updates instead of doubling. */
export function findMatch<T extends { name: string; kind: string; ticker: string | null; institution: string | null }>(
  found: { name: string; kind: string; ticker: string | null; institution: string | null },
  existing: T[],
): T | null {
  const sameHome = (item: T) =>
    !found.institution || !item.institution || squash(found.institution) === squash(item.institution);
  return (
    existing.find(
      (item) =>
        item.kind === found.kind &&
        sameHome(item) &&
        (found.ticker && item.ticker
          ? squash(found.ticker) === squash(item.ticker)
          : squash(found.name) === squash(item.name)),
    ) ?? null
  );
}
