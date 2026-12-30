"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { checkLogin, createUser, endSession, requireUser, startSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACCESS_IDS, noDetails, type Access, type Details } from "@/lib/details";
import { KIND_IDS, KINDS } from "@/lib/kinds";
import { cleanDate, formatMoney, readAmount, todayManila } from "@/lib/money";
import { listModels, saveChoices } from "@/lib/models";
import { answerQuestion, ReaderError, type Turn } from "@/lib/reader";
import { takeStarter } from "@/lib/starter";
import {
  addInvestment,
  addOldValue,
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
  valueInvestment,
  type Investment,
  type InvestmentInput,
} from "@/lib/store";
import { applyUpdate, type Update } from "@/lib/update";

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

const FIELDS = ["name", "kind", "institution", "ticker", "currency", "units", "invested", "value", "rate", "maturityDate", "valueDate", "note", "access", "accessNote", "cover", "dueDate", "dueAmount", "dueEvery"];

/** `before` holds what the form does not show, such as the parts and payments. */
function readInvestment(get: (key: string) => string, before: Details = noDetails()): { input: InvestmentInput } | { error: string } {
  const name = get("name").trim();
  if (!name || name.length > 120) return { error: "Give this investment a name." };
  const kind = z.enum(KIND_IDS).safeParse(get("kind"));
  if (!kind.success) return { error: "Choose what kind of investment it is." };
  const currency = get("currency").trim().toUpperCase() || "PHP";
  if (!/^[A-Z]{3}$/.test(currency)) return { error: "Use a three-letter currency, like PHP or USD." };
  const units = readAmount(get("units"));
  const invested = readAmount(get("invested"));
  const value = readAmount(get("value"));
  const rate = readAmount(get("rate"));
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
  const cover = readAmount(get("cover"));
  const dueAmount = readAmount(get("dueAmount"));
  if (cover === undefined || dueAmount === undefined) return { error: `Check the cover and the next payment for ${name}. Use digits only.` };
  const dueDate = cleanDate(get("dueDate"));
  if (get("dueDate") && !dueDate) return { error: `Check the payment date for ${name}.` };
  if (dueAmount !== null && !dueDate) return { error: `When do you have to pay for ${name}? Fill in the date.` };
  const access = get("access") as Access;
  const every = Number(get("dueEvery"));
  return {
    input: {
      details: {
        ...before,
        access: ACCESS_IDS.includes(access) ? access : null,
        accessNote: get("accessNote").trim().slice(0, 600) || null,
        cover,
        dueDate,
        dueAmount,
        dueEvery: dueDate && [1, 3, 6, 12].includes(every) ? every : null,
        dueNote: dueDate === before.dueDate ? before.dueNote : null,
      },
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
  let id = String(form.get("id") ?? "");
  const before = id ? listInvestments(user.id).find((i) => i.id === id) : undefined;
  if (id && !before) return { error: "This investment is gone." };
  const read = readInvestment((key) => values[key] ?? "", before?.details);
  if ("error" in read) return { error: read.error };
  // Another total, currency or kind means the old parts no longer add up.
  if (before && (read.input.value !== before.value || read.input.currency !== before.currency || read.input.kind !== before.kind)) read.input.details!.parts = [];
  if (id) {
    if (!replaceInvestment(user.id, id, read.input)) return { error: "This investment is gone." };
  } else {
    clearExamples(user.id);
    id = addInvestment(user.id, read.input);
  }
  revalidatePath("/", "layout");
  redirect(`/investments/${id}`);
}

async function quickUpdate(form: FormData, update: (current: Investment) => Update | { error: string }): Promise<FormState> {
  const user = await requireUser();
  const id = String(form.get("id") ?? "");
  const current = listInvestments(user.id).find((i) => i.id === id);
  if (!current) return { error: "This investment is gone." };
  const date = cleanDate(String(form.get("date") ?? ""));
  if (!date || date > todayManila()) return { error: "Check the date. It cannot be in the future." };
  const asked = update(current);
  if ("error" in asked) return asked;
  const now = asked.parts && current.currency === "PHP" ? await valueInvestment(current) : null;
  const prices = now?.partsNow.map((p) => (p.live && p.units && p.pesos !== null ? p.pesos / p.units : null));
  const applied = applyUpdate(current, { ...asked, date, prices });
  if ("error" in applied) return applied;
  db().transaction(() => {
    replaceInvestment(user.id, id, applied.input);
    if (applied.oldValue !== null) addOldValue(user.id, id, date, applied.oldValue);
  })();
  revalidatePath("/", "layout");
  redirect(`/investments/${id}`);
}

const DIGITS = { error: "Check the number. Type it like 12500.50." };

export async function updateNumbers(_previous: FormState, form: FormData): Promise<FormState> {
  return quickUpdate(form, (current) => {
    const count = current.details.parts.length;
    const base = { date: "", added: null, paidBill: false };
    if (count === 0 && form.has("units")) {
      const units = readAmount(form.get("units"));
      return units === undefined || units === null ? DIGITS : { ...base, value: null, parts: null, units };
    }
    if (count === 0) {
      const value = readAmount(form.get("value"));
      return value === undefined ? DIGITS : { ...base, value, parts: null };
    }
    const parts = Array.from({ length: count }, (_, i) => readAmount(form.get(`part.${i}`)));
    if (parts.some((p) => p === null || p === undefined)) return DIGITS;
    return { ...base, value: null, parts: parts as number[] };
  });
}

export async function addMoney(_previous: FormState, form: FormData): Promise<FormState> {
  return quickUpdate(form, () => {
    const added = readAmount(form.get("added"));
    if (!added) return DIGITS;
    return { date: "", value: null, parts: null, added, paidBill: form.get("paidBill") === "on" };
  });
}

/** Takes one payment back out, for when it was a mistake. */
export async function removePayment(form: FormData): Promise<void> {
  const user = await requireUser();
  const [id, date, amount] = String(form.get("id")).split("|");
  const current = listInvestments(user.id).find((i) => i.id === id);
  const at = current?.details.payments.findIndex((p) => p.date === date && p.amount === Number(amount)) ?? -1;
  if (current && at >= 0) {
    const [gone] = current.details.payments.splice(at, 1);
    replaceInvestment(user.id, id, { ...current, invested: current.invested === null ? null : Math.max(0, current.invested - gone.amount) });
  }
  revalidatePath("/", "layout");
  redirect(`/investments/${id}`);
}

export async function loadStarter(): Promise<void> {
  const user = await requireUser();
  takeStarter(user.id);
  revalidatePath("/", "layout");
  redirect("/home");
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
  const found = proposals(user.id, paper.result);
  const count = found.length;
  const mine = new Map(listInvestments(user.id).map((i) => [i.id, i]));
  const chosen: { input: InvestmentInput; target: string }[] = [];
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    if (form.get(`${i}.keep`) !== "on") continue;
    const read = readInvestment((key) => String(form.get(`${i}.${key}`) ?? ""));
    if ("error" in read) return { error: read.error };
    if (read.input.value === found[i].input.value) read.input.details!.parts = found[i].input.details?.parts ?? [];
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

export async function askTarsi(chatId: string, history: Turn[]): Promise<{ answer: string } | { error: string }> {
  const user = await requireUser();
  const parsed = History.safeParse(history);
  if (!z.uuid().safeParse(chatId).success || !parsed.success || parsed.data.at(-1)?.role !== "user" || parsed.data[0].role !== "user")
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
      inside: i.partsNow.map((p) => ({ name: p.name, worthInPesos: p.pesos === null ? "unknown" : formatMoney(p.pesos), about: p.about })),
      canTakeOut: i.details.access,
      takingOutNote: i.details.accessNote,
      insuranceCover: i.details.cover === null ? null : formatMoney(i.details.cover, i.currency),
      nextPayment: i.details.dueDate && { date: i.details.dueDate, amount: i.details.dueAmount, note: i.details.dueNote },
      facts: i.details.facts,
      thingsToCheck: i.details.checks,
      lastPayments: i.details.payments.slice(0, 12),
    })),
    papers: listPapers(user.id)
      .filter((p) => p.result)
      .slice(0, 12)
      .map((p) => ({ title: p.result?.title, date: p.result?.statementDate, headline: p.result?.headline, watchOuts: p.result?.watchOuts })),
  });
  try {
    return { answer: await answerQuestion(user.id, chatId, facts, parsed.data) };
  } catch (error) {
    return { error: error instanceof ReaderError ? error.message : "Something went wrong. Try again." };
  }
}

export async function chooseModels(_previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const { papers, ask } = typed(form, ["papers", "ask"]);
  const models = await listModels();
  if (!models.some((m) => m.key === papers && m.readsPapers) || !models.some((m) => m.key === ask))
    return { error: "One of those models is not on the list anymore. Choose another one." };
  saveChoices(user.id, { papers, ask });
  revalidatePath("/", "layout");
  redirect("/brain?saved=1");
}
