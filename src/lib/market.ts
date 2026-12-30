import "server-only";
import { z } from "zod";
import { db } from "./db";
import { todayManila } from "./money";

/** Free public sources; none needs a key. A failed call falls back to the last saved answer. */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const PSE_HOSTS = ["https://phisix-api3.appspot.com", "https://phisix-api4.appspot.com"];

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const inFlight = new Map<string, Promise<unknown>>();

export async function cached<T>(key: string, maxAge: number, load: () => Promise<T>): Promise<T | null> {
  const row = db().prepare("SELECT json, at FROM cache WHERE key = ?").get(key) as { json: string; at: number } | undefined;
  if (row && Date.now() - row.at < maxAge) return JSON.parse(row.json) as T;
  let job = inFlight.get(key) as Promise<T> | undefined;
  if (!job) {
    job = load().finally(() => inFlight.delete(key));
    inFlight.set(key, job);
  }
  try {
    const fresh = await job;
    db().prepare("INSERT OR REPLACE INTO cache (key, json, at) VALUES (?, ?, ?)").run(key, JSON.stringify(fresh), Date.now());
    return fresh;
  } catch (error) {
    console.warn(`[market] ${key} failed:`, error instanceof Error ? error.message : error);
    return row ? (JSON.parse(row.json) as T) : null;
  }
}

export interface Quote {
  symbol: string;
  name: string;
  price: number;
  currency: string;
  date: string;
}

const PseSchema = z.object({
  as_of: z.string(),
  stocks: z.array(
    z.object({ name: z.string(), symbol: z.string(), price: z.object({ currency: z.string(), amount: z.number() }) }),
  ),
});

async function fetchPse(path: string): Promise<z.infer<typeof PseSchema>> {
  let last: unknown;
  for (const host of PSE_HOSTS) {
    try {
      return PseSchema.parse(await getJson(`${host}/${path}`));
    } catch (error) {
      last = error;
    }
  }
  throw last;
}

export async function pseQuotes(): Promise<Record<string, Quote>> {
  const quotes = await cached("pse:all", 15 * MINUTE, async () => {
    const data = await fetchPse("stocks.json");
    if (data.stocks.length === 0) throw new Error("empty list");
    const date = data.as_of.slice(0, 10);
    return Object.fromEntries(
      data.stocks.map((s) => [s.symbol, { symbol: s.symbol, name: s.name, price: s.price.amount, currency: "PHP", date }]),
    ) as Record<string, Quote>;
  });
  return quotes ?? {};
}

export interface PricePoint {
  date: string;
  price: number;
}

/** One price a year for five years. Weekends and holidays have no price, so step back a few days. */
export async function pseHistory(symbol: string): Promise<PricePoint[]> {
  if (!/^[A-Z0-9]{1,8}$/.test(symbol)) return [];
  const today = new Date(`${todayManila()}T00:00:00Z`);
  const years = await Promise.all(
    [5, 4, 3, 2, 1].map((back) => {
      const day = new Date(today);
      day.setUTCFullYear(day.getUTCFullYear() - back);
      const label = day.toISOString().slice(0, 7);
      return cached<PricePoint>(`pse:${symbol}:${label}`, 365 * DAY, async () => {
        for (let step = 0; step < 6; step++) {
          const date = new Date(day.getTime() - step * DAY);
          if (date.getUTCDay() === 0 || date.getUTCDay() === 6) continue;
          const iso = date.toISOString().slice(0, 10);
          try {
            const data = await fetchPse(`stocks/${symbol}.${iso}.json`);
            const price = data.stocks[0]?.price.amount;
            if (price) return { date: iso, price };
          } catch {
            // market closed that day: try the day before
          }
        }
        throw new Error("no trading day found");
      });
    }),
  );
  return years.filter((p): p is PricePoint => p !== null);
}

const ChartSchema = z.object({
  chart: z.object({
    result: z
      .array(
        z.object({
          meta: z.object({
            symbol: z.string(),
            currency: z.string(),
            regularMarketPrice: z.number(),
            regularMarketTime: z.number(),
            longName: z.string().optional(),
            shortName: z.string().optional(),
          }),
          timestamp: z.array(z.number()).optional(),
          indicators: z.object({ quote: z.array(z.object({ close: z.array(z.number().nullable()).optional() })) }),
        }),
      )
      .nullable(),
  }),
});

export async function worldQuote(symbol: string): Promise<{ quote: Quote; history: PricePoint[] } | null> {
  if (!/^[A-Z0-9.^=-]{1,15}$/.test(symbol)) return null;
  return cached(`world:${symbol}`, 15 * MINUTE, async () => {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1mo`;
    const result = ChartSchema.parse(await getJson(url)).chart.result?.[0];
    if (!result) throw new Error("unknown symbol");
    const day = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
    const closes = result.indicators.quote[0]?.close ?? [];
    const history = (result.timestamp ?? []).flatMap((at, i) => {
      const price = closes[i];
      return price ? [{ date: day(at), price }] : [];
    });
    // London prices come in pence.
    const pence = result.meta.currency === "GBp";
    const scale = pence ? 0.01 : 1;
    return {
      quote: {
        symbol,
        name: result.meta.longName ?? result.meta.shortName ?? symbol,
        price: result.meta.regularMarketPrice * scale,
        currency: pence ? "GBP" : result.meta.currency,
        date: day(result.meta.regularMarketTime),
      },
      history: history.map((p) => ({ ...p, price: p.price * scale })),
    };
  });
}

const RatesSchema = z.object({ date: z.string(), rates: z.record(z.string(), z.number()) });

/** Pesos for one unit of a currency. */
export async function pesosPer(currency: string): Promise<{ rate: number; date: string } | null> {
  if (currency === "PHP") return { rate: 1, date: todayManila() };
  if (!/^[A-Z]{3}$/.test(currency)) return null;
  return cached(`fx:${currency}`, 6 * 60 * MINUTE, async () => {
    const data = RatesSchema.parse(await getJson(`https://api.frankfurter.dev/v1/latest?base=${currency}&symbols=PHP`));
    if (!data.rates.PHP) throw new Error("no peso rate");
    return { rate: data.rates.PHP, date: data.date };
  });
}

export interface Inflation {
  latest: number;
  latestYear: string;
  average: number;
  years: number;
}

export async function philippineInflation(): Promise<Inflation | null> {
  return cached("inflation:ph", 7 * DAY, async () => {
    const raw = await getJson("https://api.worldbank.org/v2/country/PHL/indicator/FP.CPI.TOTL.ZG?format=json&per_page=8");
    const rows = z.tuple([z.unknown(), z.array(z.object({ date: z.string(), value: z.number().nullable() }))]).parse(raw)[1];
    const known = rows.filter((r): r is { date: string; value: number } => r.value !== null).slice(0, 5);
    if (known.length === 0) throw new Error("no inflation data");
    return {
      latest: known[0].value,
      latestYear: known[0].date,
      average: known.reduce((sum, r) => sum + r.value, 0) / known.length,
      years: known.length,
    };
  });
}

/** The 30 biggest Philippine companies rolled into one number. */
export async function pseIndex(): Promise<{ now: number; date: string; then: PricePoint } | null> {
  const data = await worldQuote("PSEI.PS");
  if (!data || data.history.length === 0) return null;
  // Yahoo sometimes sends only the last day. Comparing that with today says nothing.
  if (Date.parse(data.quote.date) - Date.parse(data.history[0].date) < 330 * DAY) return null;
  return { now: data.quote.price, date: data.quote.date, then: data.history[0] };
}
