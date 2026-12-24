import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { InvestmentInput } from "@/lib/store";

const dir = mkdtempSync(path.join(tmpdir(), "investo-"));
vi.stubEnv("DATA_DIR", dir);

const store = await import("@/lib/store");
const { db } = await import("@/lib/db");
const { checkFile } = await import("@/lib/files");

const fund: InvestmentInput = {
  name: "Bond Fund", kind: "uitf", institution: "BPI", ticker: null, currency: "PHP", units: 10,
  invested: 1000, value: 1100, rate: null, maturityDate: null, valueDate: "2026-06-30", note: null,
};

beforeAll(() => {
  for (const id of ["ana", "ben"])
    db().prepare("INSERT INTO users (id, name, email, password, created_at) VALUES (?, ?, ?, 'x', 0)").run(id, id, `${id}@example.test`);
});
afterAll(() => {
  db().close();
  rmSync(dir, { recursive: true });
});

describe("privacy", () => {
  it("never lets one person see, change or delete another's things", async () => {
    const id = store.addInvestment("ana", fund);
    const paper = await store.savePaper("ana", { filename: "a.txt", mime: "text/plain", bytes: Buffer.from("hi"), sha: "s1" });
    expect(store.listInvestments("ben")).toEqual([]);
    expect(store.valueLog("ben", id)).toEqual([]);
    expect(store.replaceInvestment("ben", id, fund)).toBe(false);
    store.deleteInvestment("ben", id);
    expect(store.getPaper("ben", paper.id)).toBeNull();
    await store.deletePaper("ben", paper.id);
    expect(store.getPaper("ana", paper.id)).not.toBeNull();
    expect(store.listInvestments("ana")).toHaveLength(1);
  });
});

describe("papers over time", () => {
  it("updates with a newer paper and keeps what it leaves out", () => {
    const id = store.addInvestment("ben", fund);
    const get = () => store.listInvestments("ben").find((i) => i.id === id)!;
    store.mergeInvestment("ben", get(), { ...fund, invested: null, value: 1200, valueDate: "2026-09-30" });
    expect(get()).toMatchObject({ value: 1200, invested: 1000, valueDate: "2026-09-30" });
    store.mergeInvestment("ben", get(), { ...fund, value: 900, valueDate: "2025-12-31" });
    expect(get().value).toBe(1200);
    expect(store.valueLog("ben", id).map((v) => v.value)).toEqual([900, 1100, 1200]);
  });
  it("accepts the same file only once per person", async () => {
    const file = { filename: "b.txt", mime: "text/plain", bytes: Buffer.from("x"), sha: "s2" };
    expect((await store.savePaper("ben", file)).isNew).toBe(true);
    expect((await store.savePaper("ben", file)).isNew).toBe(false);
  });
});

describe("checkFile", () => {
  it("looks inside the file, not at its name", () => {
    expect(checkFile("x.pdf", Buffer.from("MZ not a pdf")).ok).toBe(false);
    expect(checkFile("x.bin", Buffer.from("%PDF-1.7 ..."))).toEqual({ ok: true, mime: "application/pdf" });
  });
  it("explains locked PDFs", () => {
    const check = checkFile("x.pdf", Buffer.from("%PDF-1.7 trailer << /Encrypt 5 0 R >>"));
    expect(check.ok ? "" : check.error).toMatch(/password/);
  });
});

describe("ready-made list", () => {
  it("goes into one empty account, once", async () => {
    const { takeStarter } = await import("@/lib/starter");
    const { writeFileSync } = await import("node:fs");
    db().prepare("INSERT INTO users (id, name, email, password, created_at) VALUES ('cat', 'cat', 'cat@example.test', 'x', 0)").run();
    writeFileSync(path.join(dir, "starter.json"), JSON.stringify({ title: "List", investments: [{ name: "Pot", kind: "mutual_fund", value: 30, valueDate: "2026-01-01", details: { parts: [{ name: "A", value: 10 }, { name: "B", value: 20 }] } }] }));
    expect(takeStarter("ana")).toBe(false);
    expect(takeStarter("cat")).toBe(true);
    expect(store.listInvestments("cat")[0].details.parts).toHaveLength(2);
    expect(takeStarter("cat")).toBe(false);
  });
});
