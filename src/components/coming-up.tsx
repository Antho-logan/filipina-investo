import { CalendarHeart } from "lucide-react";
import Link from "next/link";
import { daysBetween } from "@/lib/details";
import { KINDS } from "@/lib/kinds";
import { formatDate, formatMoney } from "@/lib/money";
import type { Investment } from "@/lib/store";

export function inDays(days: number): string {
  if (days < -1) return `${-days} days ago`;
  if (days === -1) return "yesterday";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days > 90) return `in about ${Math.round(days / 30.4)} months`;
  return `in ${days} days`;
}

const AHEAD = 90;

/** Bills in the next three months, added up per day and currency. */
export function ComingUp({ items, today }: { items: Investment[]; today: string }) {
  const days = new Map<string, Investment[]>();
  for (const item of items) {
    const due = item.details.dueDate;
    if (!due || daysBetween(today, due) > AHEAD) continue;
    const key = `${due} ${item.currency}`;
    days.set(key, [...(days.get(key) ?? []), item]);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, bills]) => {
      const [due, currency] = key.split(" ");
      const total = bills.reduce((sum, b) => sum + (b.details.dueAmount ?? 0), 0);
      const complete = bills.every((b) => b.details.dueAmount !== null);
      const left = daysBetween(today, due);
      return (
        <section className="coming tone-butter" key={key}>
          <CalendarHeart size={34} strokeWidth={2.2} aria-hidden="true" />
          <div>
            <h2>
              {left < 0 ? "Was this paid?" : "To pay"} {total > 0 && `${complete ? "" : "At least "}${formatMoney(total, currency)}`} {inDays(left)}
            </h2>
            <p>
              Due on {formatDate(due)}:{" "}
              {bills.map((b, i) => (
                <span key={b.id}>
                  {i > 0 && (i === bills.length - 1 ? " and " : ", ")}
                  <Link href={`/investments/${b.id}`}>{b.name}</Link>
                  {b.details.dueAmount !== null && ` (${formatMoney(b.details.dueAmount, currency)})`}
                </span>
              ))}
              . {left < 0 ? "Open it to say it is paid." : bills.some((b) => KINDS[b.kind].group === "insurance") ? "Not paying in time can stop the insurance." : ""}
            </p>
          </div>
        </section>
      );
    });
}
