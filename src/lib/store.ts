import "server-only";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { db, PAPERS_DIR } from "./db";
import type { KindId } from "./kinds";
import { pesosPer, pseQuotes, worldQuote } from "./market";
import { cleanDate, findMatch, todayManila } from "./money";
import { ReaderError, readPaper, type PaperResult } from "./reader";

/* ---------- papers ---------- */

export interface Paper {
  id: string;
  filename: string;
  mime: string;
  size: number;
  status: "reading" | "review" | "done" | "failed";
  error: string | null;
  result: PaperResult | null;
  createdAt: number;
}

interface PaperRow {
  id: string;
  filename: string;
  mime: string;
  size: number;
  status: Paper["status"];
  error: string | null;
  result: string | null;
  started_at: number;
  created_at: number;
}

const STUCK_MS = 12 * 60_000;

/** A restart can interrupt a reading; without this it would say "reading" forever. */
function releaseStuck(userId: string): void {
  db()
    .prepare("UPDATE papers SET status = 'failed', error = ? WHERE user_id = ? AND status = 'reading' AND started_at < ?")
    .run("Reading was interrupted. Press Try again.", userId, Date.now() - STUCK_MS);
}

const toPaper = (row: PaperRow): Paper => ({
  id: row.id,
  filename: row.filename,
  mime: row.mime,
  size: row.size,
  status: row.status,
  error: row.error,
  result: row.result ? (JSON.parse(row.result) as PaperResult) : null,
  createdAt: row.created_at,
});

export function listPapers(userId: string): Paper[] {
  releaseStuck(userId);
  return (db().prepare("SELECT * FROM papers WHERE user_id = ? ORDER BY created_at DESC").all(userId) as PaperRow[]).map(toPaper);
}

export function getPaper(userId: string, id: string): Paper | null {
  releaseStuck(userId);
  const row = db().prepare("SELECT * FROM papers WHERE user_id = ? AND id = ?").get(userId, id) as PaperRow | undefined;
  return row ? toPaper(row) : null;
}

export const paperPath = (id: string) => path.join(PAPERS_DIR, id);

export async function savePaper(
  userId: string,
  file: { filename: string; mime: string; bytes: Buffer; sha: string },
): Promise<{ id: string; isNew: boolean }> {
  const existing = db().prepare("SELECT id FROM papers WHERE user_id = ? AND sha = ?").get(userId, file.sha) as { id: string } | undefined;
  if (existing) return { id: existing.id, isNew: false };
  const id = randomUUID();
  db();
  await fs.writeFile(paperPath(id), file.bytes, { mode: 0o600 });
  const now = Date.now();
  const added = db()
    .prepare(
      "INSERT OR IGNORE INTO papers (id, user_id, filename, mime, size, sha, status, started_at, created_at) VALUES (?, ?, ?, ?, ?, ?, 'reading', ?, ?)",
    )
    .run(id, userId, file.filename.slice(0, 200), file.mime, file.bytes.length, file.sha, now, now);
  if (added.changes === 0) {
    await fs.rm(paperPath(id), { force: true });
    const twin = db().prepare("SELECT id FROM papers WHERE user_id = ? AND sha = ?").get(userId, file.sha) as { id: string };
    return { id: twin.id, isNew: false };
  }
  return { id, isNew: true };
}

export async function processPaper(id: string): Promise<void> {
  const row = db().prepare("SELECT mime, started_at FROM papers WHERE id = ? AND status = 'reading'").get(id) as
    | { mime: string; started_at: number }
    | undefined;
  if (!row) return;
  // Only the attempt that started this reading may save its answer.
  const finish = (status: string, error: string | null, result: string | null) =>
    db()
      .prepare("UPDATE papers SET status = ?, error = ?, result = ? WHERE id = ? AND status = 'reading' AND started_at = ?")
      .run(status, error, result, id, row.started_at);
  try {
    const result = await readPaper(await fs.readFile(paperPath(id)), row.mime);
    finish(result.investments.length > 0 ? "review" : "done", null, JSON.stringify(result));
  } catch (error) {
    if (!(error instanceof ReaderError)) console.error("[papers]", error);
    finish("failed", error instanceof ReaderError ? error.message : "Something went wrong. Try again.", null);
  }
}

export function restartPaper(userId: string, id: string): boolean {
  return (
    db()
      .prepare("UPDATE papers SET status = 'reading', error = NULL, started_at = ? WHERE id = ? AND user_id = ? AND status = 'failed'")
      .run(Date.now(), id, userId).changes === 1
  );
}

export async function deletePaper(userId: string, id: string): Promise<void> {
  const gone = db().prepare("DELETE FROM papers WHERE id = ? AND user_id = ?").run(id, userId);
  if (gone.changes === 1) await fs.rm(paperPath(id), { force: true });
}

/* ---------- investments ---------- */

export interface InvestmentInput {
  name: string;
  kind: KindId;
  institution: string | null;
  ticker: string | null;
  currency: string;
  units: number | null;
  invested: number | null;
  value: number | null;
  rate: number | null;
  maturityDate: string | null;
  valueDate: string;
  note: string | null;
}

export interface Investment extends InvestmentInput {
  id: string;
  example: boolean;
}

interface InvestmentRow {
  id: string;
  name: string;
  kind: KindId;
  institution: string | null;
  ticker: string | null;
  currency: string;
  units: number | null;
  invested: number | null;
  value: number | null;
  rate: number | null;
  maturity_date: string | null;
  value_date: string;
  note: string | null;
  example: number;
}

const toInvestment = (row: InvestmentRow): Investment => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  institution: row.institution,
  ticker: row.ticker,
  currency: row.currency,
  units: row.units,
  invested: row.invested,
  value: row.value,
  rate: row.rate,
  maturityDate: row.maturity_date,
  valueDate: row.value_date,
  note: row.note,
  example: row.example === 1,
});

export function listInvestments(userId: string): Investment[] {
  return (db().prepare("SELECT * FROM investments WHERE user_id = ? ORDER BY created_at").all(userId) as InvestmentRow[]).map(toInvestment);
}

function logValue(id: string, date: string, value: number | null): void {
  if (value === null) return;
  db().prepare("INSERT OR REPLACE INTO value_log (investment_id, date, value) VALUES (?, ?, ?)").run(id, date, value);
}

export function addInvestment(userId: string, input: InvestmentInput, example = false): string {
  const id = randomUUID();
  db()
    .prepare(
      `INSERT INTO investments (id, user_id, name, kind, institution, ticker, currency, units, invested, value, rate, maturity_date, value_date, note, example, created_at)
       VALUES (@id, @userId, @name, @kind, @institution, @ticker, @currency, @units, @invested, @value, @rate, @maturityDate, @valueDate, @note, @example, @createdAt)`,
    )
    .run({ ...input, id, userId, example: example ? 1 : 0, createdAt: Date.now() });
  logValue(id, input.valueDate, input.value);
  return id;
}

export function replaceInvestment(userId: string, id: string, input: InvestmentInput): boolean {
  const changed = db()
    .prepare(
      `UPDATE investments SET name=@name, kind=@kind, institution=@institution, ticker=@ticker, currency=@currency, units=@units,
       invested=@invested, value=@value, rate=@rate, maturity_date=@maturityDate, value_date=@valueDate, note=@note
       WHERE id=@id AND user_id=@userId`,
    )
    .run({ ...input, id, userId }).changes;
  if (changed) logValue(id, input.valueDate, input.value);
  return changed === 1;
}

/** Newer paper: update what it mentions, keep what it leaves out. Older paper: only add to the history. */
export function mergeInvestment(userId: string, current: Investment, found: InvestmentInput): void {
  if (found.valueDate < current.valueDate) {
    if (found.currency === current.currency) logValue(current.id, found.valueDate, found.value);
    return;
  }
  const sameMoney = found.currency === current.currency;
  replaceInvestment(userId, current.id, {
    ...current,
    institution: found.institution ?? current.institution,
    ticker: found.ticker ?? current.ticker,
    currency: found.currency,
    units: found.units ?? current.units,
    invested: found.invested ?? (sameMoney ? current.invested : null),
    value: found.value ?? (sameMoney ? current.value : null),
    rate: found.rate ?? current.rate,
    maturityDate: found.maturityDate ?? current.maturityDate,
    valueDate: found.value === null && sameMoney ? current.valueDate : found.valueDate,
    note: found.note ?? current.note,
  });
}

export function deleteInvestment(userId: string, id: string): void {
  db().prepare("DELETE FROM investments WHERE id = ? AND user_id = ?").run(id, userId);
}

export function clearExamples(userId: string): void {
  db().prepare("DELETE FROM investments WHERE user_id = ? AND example = 1").run(userId);
}

export function valueLog(userId: string, id: string): { date: string; value: number }[] {
  return db()
    .prepare(
      "SELECT v.date, v.value FROM value_log v JOIN investments i ON i.id = v.investment_id WHERE i.id = ? AND i.user_id = ? ORDER BY v.date",
    )
    .all(id, userId) as { date: string; value: number }[];
}

/** Turns what Claude found into rows ready for the person to check. */
export function proposals(userId: string, result: PaperResult): { input: InvestmentInput; matchId: string | null; evidence: string }[] {
  const existing = listInvestments(userId).filter((i) => !i.example);
  const taken = new Set<string>();
  return result.investments.map((found) => {
    const input: InvestmentInput = {
      name: found.name.trim().slice(0, 120) || "Unnamed investment",
      kind: found.kind,
      institution: result.institution?.slice(0, 120) ?? null,
      ticker: found.ticker?.trim().toUpperCase().slice(0, 15) || null,
      currency: /^[A-Z]{3}$/.test(found.currency.toUpperCase()) ? found.currency.toUpperCase() : "PHP",
      units: found.units,
      invested: found.invested,
      value: found.value,
      rate: found.rate,
      maturityDate: cleanDate(found.maturityDate),
      valueDate: cleanDate(result.statementDate) ?? todayManila(),
      note: found.explanation.slice(0, 1000),
    };
    const match = findMatch(input, existing.filter((i) => !taken.has(i.id)));
    if (match) taken.add(match.id);
    return { input, matchId: match?.id ?? null, evidence: found.evidence };
  });
}

/* ---------- what it is all worth ---------- */

export interface Valued extends Investment {
  /** In the investment's own currency; null when nobody knows. */
  nowValue: number | null;
  nowCurrency: string;
  pesos: number | null;
  investedPesos: number | null;
  source: "live" | "paper";
  asOf: string;
  livePrice: number | null;
  liveName: string | null;
}

export async function valueInvestment(item: Investment): Promise<Valued> {
  let nowValue = item.value;
  let nowCurrency = item.currency;
  let source: Valued["source"] = "paper";
  let asOf = item.valueDate;
  let livePrice: number | null = null;
  let liveName: string | null = null;

  if (item.ticker && (item.kind === "ph_stock" || item.kind === "foreign_stock" || item.kind === "crypto")) {
    const symbol = item.kind === "crypto" && !item.ticker.includes("-") ? `${item.ticker}-USD` : item.ticker;
    const quote = item.kind === "ph_stock" ? (await pseQuotes())[symbol] : (await worldQuote(symbol))?.quote;
    if (quote) {
      livePrice = quote.price;
      liveName = quote.name;
      if (item.units !== null) {
        nowValue = quote.price * item.units;
        nowCurrency = quote.currency;
        source = "live";
        asOf = quote.date;
      } else {
        nowCurrency = item.currency;
      }
    }
  }
  const [nowRate, paidRate] = await Promise.all([pesosPer(nowCurrency), pesosPer(item.currency)]);
  return {
    ...item,
    nowValue,
    nowCurrency,
    pesos: nowValue !== null && nowRate ? nowValue * nowRate.rate : null,
    investedPesos: item.invested !== null && paidRate ? item.invested * paidRate.rate : null,
    source,
    asOf,
    livePrice,
    liveName,
  };
}

export async function valuedInvestments(userId: string): Promise<Valued[]> {
  return Promise.all(listInvestments(userId).map(valueInvestment));
}
