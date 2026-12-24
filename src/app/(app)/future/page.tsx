import type { Metadata } from "next";
import Link from "next/link";
import { FutureView } from "@/components/future-view";
import { Tarsi } from "@/components/tarsi";
import { requireUser } from "@/lib/auth";
import { KINDS } from "@/lib/kinds";
import { philippineInflation } from "@/lib/market";
import { formatPercent, ratesFor } from "@/lib/money";
import { valuedInvestments } from "@/lib/store";

export const metadata: Metadata = { title: "Future" };

export default async function FuturePage() {
  const user = await requireUser();
  const [items, inflation] = await Promise.all([valuedInvestments(user.id), philippineInflation()]);
  const counted = items.flatMap((i) => (i.pesos !== null && i.pesos > 0 ? [{ item: i, value: i.pesos, rates: ratesFor(i.kind, i.rate) }] : []));
  if (counted.length === 0)
    return (
      <section className="empty">
        <Tarsi mood="sleepy" size={190} />
        <h1>Nothing to look ahead at yet</h1>
        <p>Add an investment first. Then you can see where it could go in 1, 5 or 20 years.</p>
        <Link className="button" href="/home">
          Add an investment
        </Link>
      </section>
    );
  return (
    <>
      <h1>What could happen?</h1>
      <p className="lead">Nobody can see the future, not even a tarsier. So here are three stories: a rough one, a so-so one and a sunny one.</p>
      {counted.some((c) => c.item.example) && <p className="note tone-butter">This still uses the pretend investments.</p>}
      <section className="card">
        <FutureView slices={counted.map(({ value, rates }) => ({ value, rates }))} inflation={inflation} />
      </section>
      <section className="card">
        <h2>Where these numbers come from</h2>
        <p>
          We pretend each investment grows by the same percentage every year. Real life goes up and down. When your paper has a fixed rate, we use that rate after tax. For Pag-IBIG the so-so story uses the last yearly dividend. New insurance payments are not included. For the rest we chose simple rates ourselves, so they are guesses and it can turn out
          worse than the rough story. Fees, fund charges and taxes on selling are not included.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Investment</th>
                <th scope="col">Rough</th>
                <th scope="col">So-so</th>
                <th scope="col">Sunny</th>
              </tr>
            </thead>
            <tbody>
              {counted.map(({ item, rates }) => (
                <tr key={item.id}>
                  <th scope="row">
                    {item.name} <span className="fine">{KINDS[item.kind].label}</span>
                  </th>
                  <td>{formatPercent(rates.rough)}</td>
                  <td>{formatPercent(rates.middle)}</td>
                  <td>{formatPercent(rates.sunny)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
