import { describe, expect, it } from "vitest";
import { cleanDate, findMatch, futurePath, gainOf, ratesFor } from "@/lib/money";

const flat = { rough: 0, middle: 0, sunny: 0 };

describe("futurePath", () => {
  it("compounds a lump sum yearly", () => {
    const path = futurePath([{ value: 1000, rates: { rough: -10, middle: 0, sunny: 10 } }], 0, 2);
    expect(path[2]).toMatchObject({ year: 2, putIn: 1000, middle: 1000 });
    expect(path[2].sunny).toBeCloseTo(1210);
    expect(path[2].rough).toBeCloseTo(810);
  });
  it("adds monthly money without growth at 0%", () => {
    expect(futurePath([{ value: 1000, rates: flat }], 100, 1)[1].middle).toBeCloseTo(2200);
  });
  it("grows monthly money at the yearly rate", () => {
    const rates = { rough: 12, middle: 12, sunny: 12 };
    const m = Math.pow(1.12, 1 / 12);
    let byHand = 1000 * 1.12;
    for (let k = 0; k < 12; k++) byHand += 100 * Math.pow(m, k);
    expect(futurePath([{ value: 1000, rates }], 100, 1)[1].middle).toBeCloseTo(byHand, 6);
  });
  it("lets each investment grow at its own rate", () => {
    const path = futurePath([{ value: 100, rates: { ...flat, sunny: 100 } }, { value: 100, rates: flat }], 0, 2);
    expect(path[2].sunny).toBeCloseTo(500);
  });
  it("shows today's money when prices rise", () => {
    expect(futurePath([{ value: 110, rates: flat }], 0, 1, 10)[1].middle).toBeCloseTo(100);
  });
});

describe("money put in", () => {
  it("matches growth when the rate equals inflation", () => {
    const five = { rough: 5, middle: 5, sunny: 5 };
    const end = futurePath([{ value: 1000, rates: five }], 100, 3, 5)[3];
    expect(end.middle).toBeCloseTo(end.putIn, 6);
  });
});

describe("ratesFor", () => {
  it("takes 20% tax off time deposit interest", () => {
    expect(ratesFor("time_deposit", 5)).toEqual({ rough: 4, middle: 4, sunny: 4 });
  });
  it("leaves MP2 untaxed and only roughly known", () => {
    expect(ratesFor("mp2", 7)).toEqual({ rough: 5, middle: 7, sunny: 8 });
  });
  it("ignores a stated rate for stocks", () => {
    expect(ratesFor("ph_stock", 50).sunny).toBeLessThan(20);
  });
});

describe("gainOf", () => {
  it("leaves out investments with an unknown cost", () => {
    expect(gainOf([{ value: 120, invested: 100 }, { value: 999, invested: null }])).toEqual({ gain: 20, invested: 100, percent: 20, missing: 1 });
  });
  it("is null when no cost is known", () => {
    expect(gainOf([{ value: 1, invested: null }])).toBeNull();
  });
});

describe("findMatch", () => {
  const mine = { id: "a", name: "BDO Unibank", kind: "ph_stock", ticker: "BDO", institution: "COL Financial" };
  it("matches the same stock at the same broker", () => {
    expect(findMatch({ name: "BDO UNIBANK INC", kind: "ph_stock", ticker: "bdo", institution: "COL financial" }, [mine])?.id).toBe("a");
  });
  it("keeps the same stock at another broker apart", () => {
    expect(findMatch({ name: "BDO", kind: "ph_stock", ticker: "BDO", institution: "BPI Trade" }, [mine])).toBeNull();
  });
});

describe("cleanDate", () => {
  it("refuses dates that do not exist", () => {
    expect(cleanDate("2026-02-30")).toBeNull();
    expect(cleanDate("2026-13-01")).toBeNull();
    expect(cleanDate("2026-11-30")).toBe("2026-11-30");
  });
});
