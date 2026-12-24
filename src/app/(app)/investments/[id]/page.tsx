import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { removeInvestment, removePayment, saveInvestment } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { inDays } from "@/components/coming-up";
import { ConfirmButton } from "@/components/confirm-button";
import { FutureView } from "@/components/future-view";
import { InvestmentFields } from "@/components/investment-fields";
import { KindSticker } from "@/components/kind-sticker";
import { PriceHistory } from "@/components/price-history";
import { MoneyForm, NumbersForm } from "@/components/update-forms";
import { requireUser } from "@/lib/auth";
import { ACCESS, daysBetween } from "@/lib/details";
import { KINDS } from "@/lib/kinds";
import { philippineInflation, pseHistory, worldQuote, type PricePoint } from "@/lib/market";
import { formatDate, formatMoney, formatPercent, ratesFor, todayManila } from "@/lib/money";
import { paidSince } from "@/lib/update";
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
  const today = todayManila();
  const more = item.details;
  const since = paidSince(item);
  const isCash = item.kind === "cash";
  const protection = item.kind === "life_insurance";
  const inside = [...item.partsNow].sort((a, b) => (b.pesos ?? 0) - (a.pesos ?? 0));
  const insideTotal = inside.reduce((sum, p) => sum + (p.pesos ?? 0), 0);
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
          <p className="big money">{item.pesos === null ? (item.nowValue === null ? "Unknown" : formatMoney(item.nowValue, item.nowCurrency, 2)) : formatMoney(item.pesos, "PHP", 2)}</p>
          {item.nowCurrency !== "PHP" && item.nowValue !== null && item.pesos !== null && <p className="fine">That is {formatMoney(item.nowValue, item.nowCurrency)}</p>}
        </div>
        <div>
          <h2>{isCash ? "Ready to use" : "How is it doing?"}</h2>
          {isCash ? (
            <p>This is money, not an investment. It stays the same until you put some in or take some out.</p>
          ) : protection ? (
            <p>This is mostly protection, so growth is not the point. The amount here is only what the paper shows you have built up so far.</p>
          ) : gain !== null && item.investedPesos ? (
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
          {since > 0 && item.invested !== null && (
            <p>
              You paid {formatMoney(since, item.currency)} after the last number. That is not counted here yet. Fill in what it says now under Update the numbers.
            </p>
          )}
          {item.rate !== null && (
            <p>
              {kind.yearlyDividend ? "The last yearly dividend was" : "It pays"} {formatPercent(item.rate, 2)}
              {kind.yearlyDividend ? ". That changes every year" : " a year"}
              {kind.interestTaxed ? `, or about ${formatPercent(item.rate * 0.8, 2)} after the 20% tax on interest` : ""}.
            </p>
          )}
          {item.maturityDate && <p>It ends on {formatDate(item.maturityDate)}.</p>}
          <p className="fine">
            {item.source === "live"
              ? inside.length > 0
                ? `Uses today's prices where we have them, last checked ${formatDate(item.asOf)}.`
                : `Live price: ${formatMoney(item.livePrice ?? 0, item.nowCurrency, 2)} for one ${item.liveName ?? item.ticker} on ${formatDate(item.asOf)}. Dividends you received are not included.`
              : `From your paper or what you typed, dated ${formatDate(item.asOf)}.${wantsLive ? " No live price: check the stock code and how many you own below." : ""}`}
          </p>
        </div>
      </section>

      {more.dueDate && (
        <section className="coming tone-butter">
          <div>
            <h2>
              Next payment{more.dueAmount !== null && `: ${formatMoney(more.dueAmount, item.currency, 2)}`} {inDays(daysBetween(today, more.dueDate))}
            </h2>
            <p>
              Due on {formatDate(more.dueDate)}. {more.dueNote}
            </p>
          </div>
        </section>
      )}

      {inside.length > 0 && (
        <section className="card">
          <h2>What is inside?</h2>
          <ul className="inside">
            {inside.map((part) => {
              const share = insideTotal > 0 && part.pesos !== null ? (part.pesos / insideTotal) * 100 : 0;
              return (
                <li key={part.name}>
                  <div className="inside-top">
                    <strong>{part.name}</strong>
                    <strong className="money">{part.pesos === null ? "Unknown" : formatMoney(part.pesos, "PHP", 2)}</strong>
                  </div>
                  <span className="bar" aria-hidden="true">
                    <i style={{ width: `${share}%` }} />
                  </span>
                  <p className="fine">
                    {share > 0 && share < 1 ? "Under 1" : share.toFixed(0)}% of this
                    {part.units !== null && `. You own ${part.units.toLocaleString("en-US", { maximumFractionDigits: 8 })} ${part.ticker ?? "units"}`}
                    {part.live && `. Live price (it was ${formatMoney(part.value, item.currency, 2)} on ${formatDate(item.valueDate)})`}
                  </p>
                  {part.about && <p>{part.about}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="facts">
        <article className="fact tone-sky">
          <h2>What is this thing?</h2>
          {item.note ? <p>{item.note}</p> : <p>{kind.explain}</p>}
        </article>
        {(more.access || more.accessNote) && (
          <article className={`fact tone-${more.access === "now" ? "mint" : "pink"}`}>
            <h2>Can you take the money out? {more.access && ACCESS[more.access].label}.</h2>
            {more.accessNote && <p>{more.accessNote}</p>}
          </article>
        )}
        {more.cover !== null && (
          <article className="fact tone-mint">
            <h2>It protects for {formatMoney(more.cover, item.currency)}</h2>
            <p>That is the cover amount on the paper: what the insurance is for when the insured person dies. It is not money you have now, so it is not in your total.</p>
          </article>
        )}
        {!isCash && (
          <article className="fact tone-butter">
            <h2>How bumpy is it? {kind.bumpy}.</h2>
            <p>{kind.bumpyWhy}</p>
          </article>
        )}
      </section>

      {more.checks.length > 0 && (
        <section className="fact tone-pink">
          <h2>Good to check</h2>
          <ul>
            {more.checks.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ul>
        </section>
      )}

      {more.facts.length > 0 && (
        <section className="card">
          <h2>What the paper says</h2>
          <dl className="paper-facts">
            {more.facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className="card update">
        <div>
          <h2>Update the numbers</h2>
          <p>Look in your app or on your newest paper and copy what it says.</p>
          <NumbersForm
            investment={item.id}
            currency={item.currency}
            today={today}
            units={item.source === "live" && inside.length === 0 ? item.units : null}
            parts={more.parts.map((p) => ({ name: p.name, amount: p.ticker && p.units !== null ? p.units : p.value, unit: p.ticker && p.units !== null ? p.ticker : null }))}
          />
        </div>
        {!isCash && (
          <div>
            <h2>I put money in</h2>
            <p>{kind.feesFirst ? "Did you pay for the insurance or add extra?" : "Did you add money or buy more?"} Write it down here.</p>
            <MoneyForm
              key={more.payments.length}
              investment={item.id}
              currency={item.currency}
              today={today}
              bill={more.dueDate && formatDate(more.dueDate)}
              hint={
                kind.feesFirst || more.parts.length > 0 || wantsLive
                  ? "This does not change what it is worth. Fill that in under Update the numbers."
                  : "This is added to what it is worth, unless the date is before your last numbers."
              }
            />
          </div>
        )}
      </section>

      {more.payments.length > 0 && (
        <details className="card">
          <summary>
            {more.payments.length} {more.payments.length === 1 ? "payment" : "payments"} written down, {formatMoney(more.payments.reduce((sum, p) => sum + p.amount, 0), item.currency)} together
          </summary>
          <ul className="payments">
            {more.payments.map((p, i) => (
              <li key={`${p.date}-${p.amount}-${i}`}>
                <span>{formatDate(p.date)}</span>
                <strong className="money">{formatMoney(p.amount, item.currency, 2)}</strong>
                <ConfirmButton action={removePayment} id={`${item.id}|${p.date}|${p.amount}`} label="Remove" question="Remove this payment?" />
              </li>
            ))}
          </ul>
        </details>
      )}

      {past.length > 1 && (
        <section className="card">
          <h2>The price of one {item.liveName ?? "share"}, over the years</h2>
          <PriceHistory points={past} currency={priceCurrency} />
          {item.kind !== "crypto" && <p className="fine">Dividends are not included. A sudden jump can also come from a stock split, when one share is cut into several smaller ones.</p>}
        </section>
      )}
      {log.length > 1 && (
        <section className="card">
          <h2>What your papers said over time</h2>
          <PriceHistory points={log.map((l) => ({ date: l.date, price: l.value }))} currency={item.currency} />
        </section>
      )}

      {item.pesos !== null && item.pesos > 0 && !protection && !isCash && (
        <section className="card">
          <h2>What could happen next?</h2>
          <p>
            {item.rate !== null && kind.yearlyDividend
              ? "The so-so story uses the last yearly dividend. The other two are a bit lower and a bit higher."
              : item.rate !== null && kind.fixedRate
              ? "This uses the rate on your paper and pretends you can keep it going at that rate."
              : "Nobody knows the future. These are three made-up stories using simple yearly rates."}{" "}
            {kind.feesFirst && "Payments you still have to make and insurance fees are not in here."}
          </p>
          <FutureView slices={[{ value: item.pesos, rates: ratesFor(item.kind, item.rate) }]} inflation={inflation} allowMonthly={false} />
        </section>
      )}

      <details className="card">
        <summary>Change the details</summary>
        <ActionForm action={saveInvestment} submit="Save changes" busy="Saving…" className="stack">
          <input type="hidden" name="id" value={item.id} />
          <InvestmentFields start={saved} today={today} />
        </ActionForm>
      </details>
      <div className="paper-actions">
        <ConfirmButton action={removeInvestment} id={item.id} label="Delete this investment" question="Delete it for good?" />
      </div>
    </>
  );
}
