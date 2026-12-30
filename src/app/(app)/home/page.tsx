import type { Metadata } from "next";
import { ArrowDown, ArrowUp } from "lucide-react";
import Link from "next/link";
import { loadExamples, loadStarter, removeExamples } from "@/app/actions";
import { ComingUp } from "@/components/coming-up";
import { DropZone } from "@/components/drop-zone";
import { KindSticker } from "@/components/kind-sticker";
import { Tarsi } from "@/components/tarsi";
import { WaitForPapers } from "@/components/wait-for-papers";
import { requireUser } from "@/lib/auth";
import { whereItGoes } from "@/lib/models";
import { ACCESS, daysBetween } from "@/lib/details";
import { GROUP_IDS, GROUPS, KINDS } from "@/lib/kinds";
import { philippineInflation, pseIndex } from "@/lib/market";
import { formatDate, formatMoney, formatPercent, gainOf, todayManila } from "@/lib/money";
import { readStarter } from "@/lib/starter";
import { listPapers, valuedInvestments, type Valued } from "@/lib/store";

export const metadata: Metadata = { title: "Home" };

function Change({ item }: { item: Valued }) {
  if (item.pesos === null) return <span className="fine">No value yet</span>;
  if (item.kind === "cash") return null;
  if (item.kind === "life_insurance") return <span className="fine">Mostly protection, not growth</span>;
  if (item.investedPesos === null) return <span className="fine">Add what you put in to see growth</span>;
  const gain = item.pesos - item.investedPesos;
  if (Math.abs(gain) < 0.5) return <span className="fine">Same as you put in</span>;
  return (
    <span className={gain > 0 ? "change up" : "change down"}>
      {gain > 0 ? <ArrowUp size={16} strokeWidth={3} aria-hidden="true" /> : <ArrowDown size={16} strokeWidth={3} aria-hidden="true" />}
      {formatMoney(Math.abs(gain))} {gain > 0 ? "more" : "less"} than you put in
    </span>
  );
}

export default async function HomePage() {
  const user = await requireUser();
  const { line: goes } = await whereItGoes(user.id, "papers");
  const [items, index, inflation] = await Promise.all([valuedInvestments(user.id), pseIndex(), philippineInflation()]);
  const papers = listPapers(user.id);
  const reading = papers.filter((p) => p.status === "reading");
  const toCheck = papers.filter((p) => p.status === "review");
  const counted = items.filter((i) => i.pesos !== null);
  const total = counted.reduce((sum, i) => sum + (i.pesos ?? 0), 0);
  // Cash does not grow by itself and life insurance is protection, so neither says anything about growth.
  const gain = gainOf(counted.filter((i) => i.kind !== "cash" && i.kind !== "life_insurance").map((i) => ({ value: i.pesos ?? 0, invested: i.investedPesos })));
  const sorted = [...items].sort((a, b) => (b.pesos ?? -1) - (a.pesos ?? -1));
  const biggest = sorted[0];
  const worst = counted
    .filter((i) => i.investedPesos !== null && i.kind !== "cash" && i.kind !== "life_insurance")
    .map((i) => ({ name: i.name, gain: (i.pesos ?? 0) - (i.investedPesos ?? 0) }))
    .sort((a, b) => a.gain - b.gain)[0];
  const sumOf = (list: Valued[]) => list.reduce((sum, i) => sum + (i.pesos ?? 0), 0);
  const cash = sumOf(items.filter((i) => i.kind === "cash"));
  const groups = GROUP_IDS.map((id) => ({ id, items: sorted.filter((i) => KINDS[i.kind].group === id) }))
    .filter((g) => g.items.length > 0)
    .map((g) => ({ ...g, sum: sumOf(g.items) }))
    .sort((a, b) => b.sum - a.sum);
  const today = todayManila();
  const old = items.filter((i) => !i.example && i.source === "paper" && daysBetween(i.asOf, today) > 60).sort((a, b) => a.asOf.localeCompare(b.asOf));
  const starter = items.some((i) => !i.example) ? null : readStarter();
  const marketMove = index ? ((index.now - index.then.price) / index.then.price) * 100 : null;

  return (
    <>
      <WaitForPapers ids={reading.map((p) => p.id)} />
      <section className="hero">
        <div>
          <p className="hello">Hi {user.name}!</p>
          {items.length === 0 ? (
            <h1>Nothing here yet. Tarsi is hungry.</h1>
          ) : (
            <>
              <h1 className="hero-label">Everything together is worth</h1>
              <p className="total money">{formatMoney(total)}</p>
              {cash > 0 && cash < total && (
                <p className="hero-line">
                  {formatMoney(cash)} of that is cash. The other {formatMoney(total - cash)} is saved, insured or invested.
                </p>
              )}
              {gain && Math.abs(gain.gain) >= 0.5 && (
                <p className="hero-line">
                  Your savings and investments are {formatMoney(Math.abs(gain.gain))} {gain.gain > 0 ? "more" : "less"} than you put in. For every ₱100, you now have{" "}
                  {formatMoney(100 + gain.percent, "PHP", 0)}.{" "}
                  {gain.gain < 0 && worst.gain < gain.gain / 2 && `Most of the drop comes from ${worst.name}. `}
                  {gain.missing > 0 && `(${gain.missing} left out: we don't know what you paid.)`}
                </p>
              )}
              {counted.length < items.length && <p className="hero-line">Not counted: {items.length - counted.length} with no value or exchange rate yet.</p>}
            </>
          )}
        </div>
        <div className="hero-tarsi">
          <Tarsi size={230} paws mood={items.length === 0 ? "sleepy" : "happy"} />
        </div>
      </section>

      <ComingUp items={items} today={today} />
      {starter && (
        <section className="note tone-mint">
          <p>
            <strong>{starter.title}</strong> {starter.investments.length} things are ready to put in this account.
          </p>
          <form action={loadStarter}>
            <button className="button small" type="submit">
              Put them in
            </button>
          </form>
        </section>
      )}
      {old.length > 0 && (
        <section className="note tone-sky">
          <p>
            <strong>{old.length === 1 ? "1 number is" : `${old.length} numbers are`} more than two months old.</strong> The oldest is from {formatDate(old[0].asOf)}. Tap one below to fill in what it says now. If you moved money between
            accounts after those dates, it can be counted twice.
          </p>
        </section>
      )}

      {items.some((i) => i.example) && (
        <section className="note tone-butter">
          <p>
            <strong>These are pretend investments</strong> so you can look around. They go away when you add your first real one.
          </p>
          <form action={removeExamples}>
            <button className="button quiet small" type="submit">
              Clear them now
            </button>
          </form>
        </section>
      )}
      {toCheck.map((p) => (
        <section className="note tone-mint" key={p.id}>
          <p>
            Tarsi finished <strong>{p.result?.title ?? p.filename}</strong>. Check the numbers so they count.
          </p>
          <Link className="button small" href={`/papers/${p.id}`}>
            Check it
          </Link>
        </section>
      ))}
      {reading.length > 0 && (
        <section className="note tone-sky" aria-live="polite">
          <p>Tarsi is reading {reading.length === 1 ? <strong>{reading[0].filename}</strong> : `${reading.length} papers`}. This can take a minute or two.</p>
        </section>
      )}

      <div className="card">
        <DropZone goes={goes} />
      </div>

      {items.length === 0 ? (
        <section className="starters">
          <Link className="button quiet" href="/investments/new">
            Type one in myself
          </Link>
          <form action={loadExamples}>
            <button className="button quiet" type="submit">
              Look around with pretend ones
            </button>
          </form>
        </section>
      ) : (
        <section>
          <div className="section-head">
            <h2>What you own</h2>
            <Link className="button small" href="/investments/new">
              Add something
            </Link>
          </div>
          <p className="fine">Tap one to see what is going on inside.</p>
          {groups.map(({ id, items: mine, sum }) => (
          <section className="group" key={id}>
          <div className="group-head">
            <h3>{GROUPS[id].label}</h3>
            <strong className="money">{formatMoney(sum)}</strong>
          </div>
          <ul className="rows card">
            {mine.map((item) => {
              const share = total > 0 && item.pesos !== null ? (item.pesos / total) * 100 : 0;
              return (
                <li key={item.id}>
                  <Link href={`/investments/${item.id}`} className="row">
                    <KindSticker kind={item.kind} />
                    <span className="row-name">
                      <strong>{item.name}</strong>
                      <span className="fine">{KINDS[item.kind].short}</span>
                      <span className="fine">
                        {item.source === "live" ? "Live price" : `Number from ${formatDate(item.asOf)}`}
                        {item.details.access && `. Take out: ${ACCESS[item.details.access].label.toLowerCase()}`}
                      </span>
                    </span>
                    <span className="row-share">
                      <span className="bar" aria-hidden="true">
                        <i style={{ width: `${share}%` }} />
                      </span>
                      <span className="fine">{share > 0 && share < 1 ? "Under 1" : share.toFixed(0)}% of your money</span>
                    </span>
                    <span className="row-value">
                      <strong className="money">{item.pesos === null ? "Unknown" : formatMoney(item.pesos)}</strong>
                      <Change item={item} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          </section>
          ))}
        </section>
      )}

      <section>
        <h2>Good to know</h2>
        <div className="facts">
          {biggest?.pesos && items.length > 1 ? (
            <article className="fact tone-pink">
              <h3>Your biggest egg</h3>
              <p>
                {formatPercent((biggest.pesos / total) * 100, 0)} of your money is in {biggest.name}.{" "}
                {KINDS[biggest.kind].bumpy === "Calm" ? "That kind is usually calm, so it helps keep the total steady." : "If that one has a bad year, you feel it the most."}
              </p>
            </article>
          ) : null}
          {index && marketMove !== null && (
            <article className="fact tone-sky">
              <h3>The whole Philippine market</h3>
              <p>
                The PSE index follows 30 big companies. It went from {index.then.price.toLocaleString("en-US", { maximumFractionDigits: 0 })} in{" "}
                {index.then.date.slice(0, 4)} to {index.now.toLocaleString("en-US", { maximumFractionDigits: 0 })} on {formatDate(index.date)}. That is{" "}
                {formatPercent(Math.abs(marketMove), 0)} {marketMove >= 0 ? "up" : "down"}, before dividends.
              </p>
            </article>
          )}
          {inflation && (
            <article className="fact tone-butter">
              <h3>Things get pricier</h3>
              <p>
                Prices in the Philippines rose {formatPercent(inflation.latest)} in {inflation.latestYear}. Something that cost ₱100 before cost about{" "}
                {formatMoney(100 + inflation.latest, "PHP", 2)} after. Your money has to grow at least that much to buy the same things.
              </p>
            </article>
          )}
        </div>
      </section>
    </>
  );
}
