"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { checkLogin, createUser, endSession, requireUser, startSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { KIND_IDS, KINDS } from "@/lib/kinds";
import { cleanDate, formatMoney, todayManila } from "@/lib/money";
import { answerQuestion, ReaderError, type Turn } from "@/lib/reader";
import {
  addInvestment,
  clearExamples,
  deleteInvestment,
  deletePaper,
  getPaper,
  listInvestments,
  listPapers,
  mergeInvestment,
  processPaper,
  proposals,
  replaceInvestment,
  restartPaper,
  valuedInvestments,
  type InvestmentInput,
} from "@/lib/store";

export interface FormState {
  error: string | null;
}

const typed = (form: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, String(form.get(k) ?? "")]));

const Email = z.string().trim().toLowerCase().pipe(z.email().max(200));

export async function signUp(_previous: FormState, form: FormData): Promise<FormState> {
  const values = typed(form, ["name", "email"]);
  const name = values.name.trim();
  const email = Email.safeParse(values.email);
  const password = String(form.get("password") ?? "");
  if (!name || name.length > 60) return { error: "What should Tarsi call you?" };
  if (!email.success) return { error: "That email does not look right." };
  if (password.length < 10) return { error: "Use at least 10 characters for your password. Three random words work well." };
  if (password.length > 200) return { error: "That password is too long." };
  const id = await createUser(name, email.data, password);
  if (!id) return { error: "There is already an account with this email. Log in instead." };
  await startSession(id);
  redirect("/home");
}

export async function logIn(_previous: FormState, form: FormData): Promise<FormState> {
  const values = typed(form, ["email"]);
  const email = Email.safeParse(values.email);
  const password = String(form.get("password") ?? "");
  if (!email.success || !password || password.length > 200) return { error: "Fill in your email and password." };
  const result = await checkLogin(email.data, password);
  if (!result.ok)
    return {
      error: result.reason === "slow_down" ? "Too many tries. Wait 15 minutes and try again." : "That email and password do not match.",
    };
  await startSession(result.userId);
  redirect("/home");
}

export async function logOut(): Promise<void> {
  await endSession();
  redirect("/login");
}

/** Reads "₱1,234.50" as 1234.5. Undefined means it was not a number. */
function readNumber(raw: unknown): number | null | undefined {
  const text = String(raw ?? "").replace(/[₱$,%\s]/g, "");
  if (text === "") return null;
  if (!/^\d+(\.\d+)?$/.test(text)) return undefined;
  const value = Number(text);
  return value <= 1e13 ? value : undefined;
}

const FIELDS = ["name", "kind", "institution", "ticker", "currency", "units", "invested", "value", "rate", "maturityDate", "valueDate", "note"];

function readInvestment(get: (key: string) => string): { input: InvestmentInput } | { error: string } {
  const name = get("name").trim();
  if (!name || name.length > 120) return { error: "Give this investment a name." };
  const kind = z.enum(KIND_IDS).safeParse(get("kind"));
  if (!kind.success) return { error: "Choose what kind of investment it is." };
  const currency = get("currency").trim().toUpperCase() || "PHP";
  if (!/^[A-Z]{3}$/.test(currency)) return { error: "Use a three-letter currency, like PHP or USD." };
  const units = readNumber(get("units"));
  const invested = readNumber(get("invested"));
  const value = readNumber(get("value"));
  const rate = readNumber(get("rate"));
  if (units === undefined || invested === undefined || value === undefined || rate === undefined)
    return { error: `Check the numbers for ${name}. Use digits only, like 12500.50.` };
  if (rate !== null && rate > 100) return { error: `The yearly rate for ${name} looks too high.` };
  const ticker = get("ticker").trim().toUpperCase() || null;
  if (ticker && !/^[A-Z0-9.^=-]{1,15}$/.test(ticker)) return { error: "A stock code has only letters and numbers, like BDO." };
  const hasLive = ticker && units !== null && ["ph_stock", "foreign_stock", "crypto"].includes(kind.data);
  if (value === null && !hasLive)
    return { error: `Fill in what ${name} is worth now, or its stock code and how many you own.` };
  const valueDate = get("valueDate") ? cleanDate(get("valueDate")) : todayManila();
  if (!valueDate || valueDate > todayManila()) return { error: `Check the date for ${name}. It cannot be in the future.` };
  const maturity = get("maturityDate");
  const maturityDate = cleanDate(maturity);
  if (maturity && !maturityDate) return { error: `Check the end date for ${name}.` };
  return {
    input: {
      name,
      kind: kind.data,
      institution: get("institution").trim().slice(0, 120) || null,
      ticker,
      currency,
      units,
      invested,
      value,
      rate,
      maturityDate,
      valueDate,
      note: get("note").trim().slice(0, 1000) || null,
    },
  };
}

export async function saveInvestment(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = typed(form, FIELDS);
  const read = readInvestment((key) => values[key] ?? "");
  if ("error" in read) return { error: read.error };
  let id = String(form.get("id") ?? "");
  if (id) {
    if (!replaceInvestment(user.id, id, read.input)) return { error: "This investment is gone." };
  } else {
    clearExamples(user.id);
    id = addInvestment(user.id, read.input);
  }
  revalidatePath("/", "layout");
  redirect(`/investments/${id}`);
}

export async function removeInvestment(form: FormData): Promise<void> {
  const user = await requireUser();
  deleteInvestment(user.id, String(form.get("id")));
  revalidatePath("/", "layout");
  redirect("/home");
}

/** The person has checked what Tarsi found; now it counts. */
export async function acceptPaper(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const paperId = String(form.get("paperId") ?? "");
  const paper = getPaper(user.id, paperId);
  if (!paper?.result) return { error: "This paper is gone." };
  if (paper.status !== "review") redirect("/home");
  const count = proposals(user.id, paper.result).length;
  const mine = new Map(listInvestments(user.id).map((i) => [i.id, i]));
  const chosen: { input: InvestmentInput; target: string }[] = [];
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    if (form.get(`${i}.keep`) !== "on") continue;
    const read = readInvestment((key) => String(form.get(`${i}.${key}`) ?? ""));
    if ("error" in read) return { error: read.error };
    const target = String(form.get(`${i}.target`) ?? "new");
    if (target !== "new") {
      if (!mine.has(target)) return { error: "One of the investments to update is gone. Reload this page." };
      if (used.has(target)) return { error: `Two rows want to update "${mine.get(target)?.name}". Set one of them to "Add as new".` };
      used.add(target);
    }
    chosen.push({ input: read.input, target });
  }
  db().transaction(() => {
    const claimed = db().prepare("UPDATE papers SET status = 'done' WHERE id = ? AND user_id = ? AND status = 'review'").run(paperId, user.id);
    if (claimed.changes === 0) return;
    for (const { input, target } of chosen) {
      const current = mine.get(target);
      if (current) mergeInvestment(user.id, current, input);
      else addInvestment(user.id, input);
    }
    if (chosen.length > 0) clearExamples(user.id);
  })();
  revalidatePath("/", "layout");
  redirect("/home");
}

export async function retryPaper(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = String(form.get("id"));
  if (restartPaper(user.id, id)) after(() => processPaper(id));
  revalidatePath("/", "layout");
}

export async function removePaper(form: FormData): Promise<void> {
  const user = await requireUser();
  await deletePaper(user.id, String(form.get("id")));
  revalidatePath("/", "layout");
  redirect("/papers");
}

/** Pretend investments, clearly marked, so a new person can look around. */
export async function loadExamples(): Promise<void> {
  const user = await requireUser();
  if (listInvestments(user.id).length === 0) {
    const today = todayManila();
    const base = { institution: "Pretend", ticker: null, currency: "PHP", units: null, rate: null, maturityDate: null, valueDate: today, note: null };
    const nextYear = `${Number(today.slice(0, 4)) + 1}-06-30`;
    const examples: InvestmentInput[] = [
      { ...base, name: "BDO shares", kind: "ph_stock", ticker: "BDO", units: 200, invested: 26000, value: null },
      { ...base, name: "Jollibee shares", kind: "ph_stock", ticker: "JFC", units: 100, invested: 21000, value: null },
      { ...base, name: "Peso bond fund", kind: "uitf", invested: 40000, value: 42350 },
      { ...base, name: "Pag-IBIG MP2", kind: "mp2", invested: 30000, value: 33900 },
      { ...base, name: "Time deposit", kind: "time_deposit", invested: 50000, value: 50000, rate: 4.5, maturityDate: nextYear },
    ];
    db().transaction(() => examples.forEach((e) => addInvestment(user.id, e, true)))();
  }
  revalidatePath("/", "layout");
  redirect("/home");
}

export async function removeExamples(): Promise<void> {
  const user = await requireUser();
  clearExamples(user.id);
  revalidatePath("/", "layout");
  redirect("/home");
}

const History = z
  .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().min(1).max(4000) }))
  .min(1)
  .max(30);

export async function askTarsi(history: Turn[]): Promise<{ answer: string } | { error: string }> {
  const user = await requireUser();
  const parsed = History.safeParse(history);
  if (!parsed.success || parsed.data.at(-1)?.role !== "user" || parsed.data[0].role !== "user")
    return { error: "Type a shorter question, or start over." };
  const items = await valuedInvestments(user.id);
  const facts = JSON.stringify({
    today: todayManila(),
    pretendExamples: items.some((i) => i.example),
    investments: items.map((i) => ({
      name: i.name,
      kind: KINDS[i.kind].label,
      where: i.institution,
      stockCode: i.ticker,
      units: i.units,
      putIn: i.invested === null ? "unknown" : formatMoney(i.invested, i.currency),
      worthNow: i.nowValue === null ? "unknown" : formatMoney(i.nowValue, i.nowCurrency),
      worthNowInPesos: i.pesos === null ? "unknown" : formatMoney(i.pesos),
      valueFrom: i.source === "live" ? "latest market price" : "the paper or what they typed",
      valueDate: i.asOf,
      yearlyRatePercent: i.rate,
      endDate: i.maturityDate,
      note: i.note,
    })),
    papers: listPapers(user.id)
      .filter((p) => p.result)
      .slice(0, 12)
      .map((p) => ({ title: p.result?.title, date: p.result?.statementDate, headline: p.result?.headline, watchOuts: p.result?.watchOuts })),
  });
  try {
    return { answer: await answerQuestion(facts, parsed.data) };
  } catch (error) {
    return { error: error instanceof ReaderError ? error.message : "Something went wrong. Try again." };
  }
}
