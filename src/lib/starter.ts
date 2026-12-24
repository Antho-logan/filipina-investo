import "server-only";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { db, DATA_DIR } from "./db";
import { DetailsSchema, partsTotal } from "./details";
import { KIND_IDS } from "./kinds";
import { addInvestment, clearExamples, listInvestments } from "./store";

/**
 * A ready-made list in the private data folder (data/starter.json). An empty account can
 * take it over with one button. After that the file is renamed, so it works only once.
 */
const amount = z.number().finite().min(0).max(1e13).nullable().default(null);
const StarterSchema = z.object({
  title: z.string().max(200),
  investments: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        kind: z.enum(KIND_IDS),
        institution: z.string().max(120).nullable().default(null),
        ticker: z.string().max(15).nullable().default(null),
        currency: z.string().regex(/^[A-Z]{3}$/).default("PHP"),
        units: amount,
        invested: amount,
        value: amount,
        rate: amount,
        maturityDate: z.iso.date().nullable().default(null),
        valueDate: z.iso.date(),
        note: z.string().max(1000).nullable().default(null),
        details: DetailsSchema,
      }),
    )
    .min(1)
    .max(200),
});

const file = () => path.join(DATA_DIR, "starter.json");

export function readStarter(): z.infer<typeof StarterSchema> | null {
  if (!fs.existsSync(file())) return null;
  try {
    const starter = StarterSchema.parse(JSON.parse(fs.readFileSync(file(), "utf8")));
    for (const { name, value, details } of starter.investments)
      if (details.parts.length > 0 && (value === null || Math.abs(partsTotal(details.parts) - value) > 0.02))
        throw new Error(`The parts of ${name} do not add up to its value`);
    return starter;
  } catch (error) {
    console.error("[starter]", error instanceof Error ? error.message : error);
    return null;
  }
}

export function takeStarter(userId: string): boolean {
  const starter = readStarter();
  if (!starter || listInvestments(userId).some((i) => !i.example)) return false;
  db().transaction(() => {
    clearExamples(userId);
    for (const item of starter.investments) addInvestment(userId, item);
    fs.renameSync(file(), path.join(DATA_DIR, "starter-used.json"));
  })();
  return true;
}
