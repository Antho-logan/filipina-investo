import { z } from "zod";

/** The extra things worth knowing about one investment. Stored as JSON next to its numbers. */

export const ACCESS = {
  now: { label: "Any time", tone: "mint" },
  sell: { label: "After selling", tone: "sky" },
  locked: { label: "Locked for now", tone: "butter" },
  unknown: { label: "Not sure yet", tone: "pink" },
} as const;
export type Access = keyof typeof ACCESS;
export const ACCESS_IDS = Object.keys(ACCESS) as Access[];

const amount = z.number().finite().min(0).max(1e13);
const day = z.iso.date();

export const PartSchema = z.object({
  name: z.string().min(1).max(120),
  /** Coin or stock code. Together with units this gives a live price. */
  ticker: z.string().max(15).nullable().default(null),
  units: amount.nullable().default(null),
  /** In the investment's own currency, on the date of its numbers. */
  value: amount,
  about: z.string().max(600).nullable().default(null),
});
export type Part = z.infer<typeof PartSchema>;

export const DetailsSchema = z.object({
  access: z.enum(ACCESS_IDS).nullable().default(null),
  accessNote: z.string().max(600).nullable().default(null),
  /** What life insurance pays out. */
  cover: amount.nullable().default(null),
  dueDate: day.nullable().default(null),
  dueAmount: amount.nullable().default(null),
  /** Months between bills; null when it does not repeat. */
  dueEvery: z.number().int().min(1).max(12).nullable().default(null),
  dueNote: z.string().max(600).nullable().default(null),
  parts: z.array(PartSchema).max(40).default([]),
  payments: z.array(z.object({ date: day, amount })).max(2000).default([]),
  facts: z.array(z.object({ label: z.string().max(80), value: z.string().max(200) })).max(40).default([]),
  /** Things to look into or ask about. */
  checks: z.array(z.string().max(500)).max(20).default([]),
});
export type Details = z.infer<typeof DetailsSchema>;

export const noDetails = (): Details => DetailsSchema.parse({});

export function readDetails(json: string | null): Details {
  if (!json) return noDetails();
  const parsed = DetailsSchema.safeParse(JSON.parse(json));
  if (!parsed.success) throw new Error("Saved details are damaged");
  return parsed.data;
}

export const partsTotal = (parts: Part[]) => Math.round(parts.reduce((sum, p) => sum + p.value, 0) * 100) / 100;

/** The same day some months later; 31 January becomes 28 February. */
export function addMonths(iso: string, months: number): string {
  const [year, month, dayOfMonth] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(dayOfMonth, last))).toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
