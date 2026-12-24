import { describe, expect, it } from "vitest";
import { addMonths, noDetails } from "@/lib/details";
import { readAmount } from "@/lib/money";
import type { InvestmentInput } from "@/lib/store";
import { applyUpdate, paidSince, type Applied } from "@/lib/update";

const base: InvestmentInput = {
  name: "Thing", kind: "mp2", institution: null, ticker: null, currency: "PHP", units: null,
  invested: 1000, value: 1100, rate: null, maturityDate: null, valueDate: "2026-06-30", note: null, details: noDetails(),
};
const nothing = { date: "2026-07-10", value: null, parts: null, added: null, paidBill: false };
const ok = (a: Applied) => {
  if ("error" in a) throw new Error(a.error);
  return a;
};

describe("applyUpdate", () => {
  it("adds new money to savings and to what was put in", () => {
    const { input } = ok(applyUpdate(base, { ...nothing, added: 500 }));
    expect(input).toMatchObject({ invested: 1500, value: 1600, valueDate: "2026-07-10" });
    expect(input.details.payments).toEqual([{ date: "2026-07-10", amount: 500 }]);
  });
  it("does not count money twice when it went in before the last numbers", () => {
    expect(ok(applyUpdate(base, { ...nothing, date: "2026-05-01", added: 500 })).input).toMatchObject({ invested: 1500, value: 1100, valueDate: "2026-06-30" });
  });
  it("keeps an insurance value the same after a payment and moves the bill a year", () => {
    const vul = { ...base, kind: "vul_insurance" as const, details: { ...noDetails(), dueDate: "2027-01-16", dueAmount: 300, dueEvery: 12 } };
    const { input } = ok(applyUpdate(vul, { ...nothing, added: 300, paidBill: true }));
    expect(input).toMatchObject({ invested: 1300, value: 1100, valueDate: "2026-06-30" });
    expect(input.details).toMatchObject({ dueDate: "2028-01-16", dueAmount: 300 });
  });
  it("adds up parts, and reads coins as coins", () => {
    const part = { about: null, units: null, ticker: null };
    const details = { ...noDetails(), parts: [{ ...part, name: "Coin", ticker: "BTC", units: 2, value: 1000 }, { ...part, name: "Rest", value: 100 }] };
    const { input } = ok(applyUpdate({ ...base, kind: "crypto", details }, { ...nothing, parts: [3, 50] }));
    expect(input.details.parts[0]).toMatchObject({ units: 3, value: 1500 });
    expect(input.value).toBe(1550);
  });
  it("puts an older value in the history only", () => {
    const applied = ok(applyUpdate(base, { ...nothing, date: "2026-01-01", value: 900 }));
    expect(applied.input.value).toBe(1100);
    expect(applied.oldValue).toBe(900);
  });
  it("asks for something to save", () => {
    expect(applyUpdate(base, nothing)).toHaveProperty("error");
  });
});

describe("readAmount", () => {
  it.each([["₱1,234.50", 1234.5], ["1.234,50", 1234.5], ["1234,5", 1234.5], ["1,234", 1234], ["1.234.567", 1234567], ["0.024", 0.024], ["", null], ["abc", undefined], ["1,23,4", undefined]])("reads %s", (text, value) => {
    expect(readAmount(text)).toBe(value);
  });
});

describe("addMonths", () => {
  it("stays inside short months", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2027-01-16", 12)).toBe("2028-01-16");
  });
});

describe("money that went in after the last value", () => {
  it("does not make a fresh insurance payment look like a loss", () => {
    const { input } = ok(applyUpdate({ ...base, kind: "vul_insurance" }, { ...nothing, added: 300 }));
    expect(input.invested! - paidSince(input)).toBe(1000);
    const later = ok(applyUpdate(input, { ...nothing, date: "2026-08-01", value: 1200 })).input;
    expect(later.invested! - paidSince(later)).toBe(1300);
  });
  it("uses today's price for coins and refuses old dates", () => {
    const details = { ...noDetails(), parts: [{ name: "Coin", ticker: "BTC", units: 2, value: 1000, about: null }] };
    const coins = { ...base, kind: "crypto" as const, details };
    expect(ok(applyUpdate(coins, { ...nothing, parts: [3], prices: [400] })).input.value).toBe(1200);
    expect(applyUpdate(coins, { ...nothing, date: "2026-01-01", parts: [3] })).toHaveProperty("error");
  });
  it("changes how many shares there are", () => {
    expect(ok(applyUpdate({ ...base, kind: "ph_stock", ticker: "BDO", units: 5, value: null }, { ...nothing, units: 8 })).input).toMatchObject({ units: 8, value: null, valueDate: "2026-07-10" });
  });
});
