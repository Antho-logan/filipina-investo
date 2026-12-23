import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { removeInvestment, saveInvestment } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { FutureView } from "@/components/future-view";
import { InvestmentFields } from "@/components/investment-fields";
import { KindSticker } from "@/components/kind-sticker";
import { PriceHistory } from "@/components/price-history";
import { requireUser } from "@/lib/auth";
import { KINDS } from "@/lib/kinds";
import { philippineInflation, pseHistory, worldQuote, type PricePoint } from "@/lib/market";
import { formatDate, formatMoney, formatPercent, ratesFor, todayManila } from "@/lib/money";
import { listInvestments, valueInvestment, valueLog, type Valued } from "@/lib/store";

export const metadata: Metadata = { title: "Investment" };

async function priceHistory(item: Valued): Promise<PricePoint[]> {
  if (!item.ticker || item.livePrice === null) return [];
  if (item.kind === "ph_stock") {
    const past = await pseHistory(item.ticker);
    return [...past, { date: item.source === "live" ? item.asOf : todayManila(), price: item.livePrice }];
  }
  const symbol = item.kind === "crypto" && !item.ticker.includes("-") ? `${item.ticker}-USD` : item.ticker;
  return (await worldQuote(symbol))?.history ?? [];
}

export default async function InvestmentPage(props: PageProps<"/investments/[id]">) {
  const user = await requireUser();
  const { id } = await props.params;
  const saved = listInvestments(user.id).find((i) => i.id === id);
  if (!saved) notFound();
  const item = await valueInvestment(saved);
  const [prices, inflation] = await Promise.all([priceHistory(item), philippineInflation()]);
  const log = valueLog(user.id, id);
  const kind = KINDS[item.kind];
  const gain = item.pesos !== null && item.investedPesos ? item.pesos - item.investedPesos : null;
  const past = prices.length > 1 ? prices : [];
  const priceCurrency = item.kind === "ph_stock" ? "PHP" : ((await worldQuote(item.kind === "crypto" && item.ticker && !item.ticker.includes("-") ? `${item.ticker}-USD` : (item.ticker ?? "")))?.quote.currency ?? "USD");
  const wantsLive = ["ph_stock", "foreign_stock", "crypto"].includes(item.kind);

  return (
    <>
      <header className="inv-head">
        <KindSticker kind={item.kind} />
        <div>
          <p className="fine">{[kind.label, item.institution, item.example && "pretend"].filter(Boolean).join(", ")}</p>
          <h1>{item.name}</h1>
        </div>
      </header>

      <section className="card doing">
        <div>
          <p className="fine">Worth now</p>
          <p className="big money">{item.pesos === null ? (item.nowValue === null ? "Unknown" : formatMoney(item.nowValue, item.nowCurrency)) : formatMoney(item.pesos)}</p>
          {item.nowCurrency !== "PHP" && item.nowValue !== null && item.pesos !== null && <p className="fine">That is {formatMoney(item.nowValue, item.nowCurrency)}</p>}
        </div>
        <div>
          <h2>How is it doing?</h2>
          {gain !== null && item.investedPesos ? (
            <p>
              You put in {formatMoney(item.investedPesos)}.{" "}
              {Math.abs(gain) < 0.5
                ? "It is worth the same now."
                : `It is now worth ${formatMoney(Math.abs(gain))} ${gain > 0 ? "more" : "less"}. That is ${formatPercent((Math.abs(gain) / item.investedPesos) * 100)} ${gain > 0 ? "up" : "down"} in total, not per year.`}
              {item.currency !== "PHP" && " Both amounts use today's exchange rate."}
            </p>
          ) : (
            <p>Fill in what you put in, and Tarsi can tell you if it grew.</p>
          )}
          {item.rate !== null && (
            <p>
              It pays {formatPercent(item.rate, 2)} a year{kind.interestTaxed ? `, or about ${formatPercent(item.rate * 0.8, 2)} after the 20% tax on interest` : ""}.
              {item.maturityDate && ` It ends on ${formatDate(item.maturityDate)}.`}
            </p>
          )}
          <p className="fine">
            {item.source === "live"
              ? `Live price: ${formatMoney(item.livePrice ?? 0, item.nowCurrency, 2)} for one ${item.liveName ?? item.ticker} on ${formatDate(item.asOf)}. Dividends you received are not included.`
              : `From your paper or what you typed, dated ${formatDate(item.asOf)}.${wantsLive ? " No live price: check the stock code and how many you own below." : ""}`}
          </p>
        </div>
      </section>

      <section className="facts">
        <article className="fact tone-sky">
          <h2>What is this thing?</h2>
          <p>{kind.explain}</p>
          {item.note && <p>{item.note}</p>}
        </article>
        <article className="fact tone-butter">
          <h2>How bumpy is it? {kind.bumpy}.</h2>
          <p>{kind.bumpyWhy}</p>
        </article>
      </section>

      {past.length > 1 && (
        <section className="card">
          <h2>The price of one, over the years</h2>
          <PriceHistory points={past} currency={priceCurrency} />
          <p className="fine">Dividends are not included. A sudden jump can also come from a stock split, when one share is cut into several smaller ones.</p>
        </section>
      )}
      {log.length > 1 && (
        <section className="card">
          <h2>What your papers said over time</h2>
          <PriceHistory points={log.map((l) => ({ date: l.date, price: l.value }))} currency={item.currency} />
        </section>
      )}

      {item.pesos !== null && item.pesos > 0 && (
        <section className="card">
          <h2>What could happen next?</h2>
          <p>
            {item.rate !== null && kind.fixedRate
              ? "This uses the rate on your paper and pretends you can keep it going at that rate."
              : "Nobody knows the future. These are three made-up stories using simple yearly rates."}
          </p>
          <FutureView slices={[{ value: item.pesos, rates: ratesFor(item.kind, item.rate) }]} inflation={inflation} allowMonthly={false} />
        </section>
      )}

      <details className="card">
        <summary>Change the details</summary>
        <ActionForm action={saveInvestment} submit="Save changes" busy="Saving…" className="stack">
          <input type="hidden" name="id" value={item.id} />
          <InvestmentFields start={saved} today={todayManila()} />
        </ActionForm>
      </details>
      <div className="paper-actions">
        <ConfirmButton action={removeInvestment} id={item.id} label="Delete this investment" question="Delete it for good?" />
      </div>
    </>
  );
}
