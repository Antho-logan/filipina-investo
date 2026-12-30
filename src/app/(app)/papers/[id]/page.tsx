import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { acceptPaper, removePaper, retryPaper } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { InvestmentFields } from "@/components/investment-fields";
import { Tarsi } from "@/components/tarsi";
import { WaitForPapers } from "@/components/wait-for-papers";
import { requireUser } from "@/lib/auth";
import { cleanDate, formatDate, todayManila } from "@/lib/money";
import { getPaper, listInvestments, proposals } from "@/lib/store";

export const metadata: Metadata = { title: "Paper" };

function List({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  if (items.length === 0) return null;
  return (
    <section className={`fact tone-${tone}`}>
      <h2>{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

export default async function PaperPage(props: PageProps<"/papers/[id]">) {
  const user = await requireUser();
  const paper = getPaper(user.id, (await props.params).id);
  if (!paper) notFound();
  const result = paper.result;
  const actions = (
    <div className="paper-actions">
      <a href={`/api/papers/${paper.id}/file`} target="_blank" rel="noreferrer">
        Open the original
      </a>
      <ConfirmButton action={removePaper} id={paper.id} label="Delete this paper" question="Delete this paper and its explanation? Your investments stay." />
    </div>
  );

  if (!result)
    return (
      <section className="empty">
        <WaitForPapers ids={paper.status === "reading" ? [paper.id] : []} />
        <Tarsi mood={paper.status === "reading" ? "reading" : "oops"} size={190} />
        <h1>{paper.status === "reading" ? "Tarsi is reading" : "Tarsi could not read this yet"}</h1>
        <p>{paper.status === "reading" ? `${paper.filename} usually takes a minute or two. You can leave this page.` : paper.error}</p>
        {paper.status === "failed" && (
          <form action={retryPaper}>
            <input type="hidden" name="id" value={paper.id} />
            <button className="button" type="submit">
              Try again
            </button>
          </form>
        )}
        {paper.status === "failed" && (
          <Link href="/brain">Choose another AI model</Link>
        )}
        {actions}
      </section>
    );

  const found = paper.status === "review" ? proposals(user.id, result) : [];
  const mine = listInvestments(user.id).filter((i) => !i.example);
  const today = todayManila();
  const statementDate = cleanDate(result.statementDate);
  return (
    <>
      <header className="paper-head">
        <p className="fine">
          {[result.institution, statementDate && formatDate(statementDate)].filter(Boolean).join(", ") || paper.filename}
        </p>
        <h1>{result.title}</h1>
        <p className="lead">{result.headline}</p>
        {found.length > 0 && (
          <a className="button" href="#check">
            Check {found.length === 1 ? "the numbers" : `the ${found.length} investments`} Tarsi found
          </a>
        )}
      </header>
      {!result.isInvestmentPaper && (
        <p className="note tone-butter">This does not look like an investment paper, but here is what it says.</p>
      )}
      <section className="card story">
        {result.story.map((part) => (
          <p key={part}>{part}</p>
        ))}
      </section>

      <div className="facts">
        <List title="Good news" items={result.goodNews} tone="mint" />
        <List title="Watch out for" items={result.watchOuts} tone="pink" />
        <List title="Questions to ask" items={result.questions} tone="sky" />
        <List title="Tarsi was not sure about" items={result.unsure} tone="butter" />
      </div>

      {result.words.length > 0 && (
        <section className="card">
          <h2>Hard words on this paper</h2>
          <dl className="words">
            {result.words.map((w) => (
              <div key={w.word}>
                <dt>{w.word}</dt>
                <dd>{w.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {found.length > 0 && (
        <section className="card" id="check">
          <h2>Did Tarsi read this right?</h2>
          <p>Compare the numbers with your paper and fix what is wrong. They only count after you save.</p>
          <ActionForm action={acceptPaper} submit="Looks right, save" busy="Saving…" className="stack">
            <input type="hidden" name="paperId" value={paper.id} />
            {found.map(({ input, matchId, evidence }, i) => (
              <fieldset className="found" key={i}>
                <legend>{input.name}</legend>
                <blockquote>
                  <span className="fine">Tarsi read this on your paper</span>
                  {evidence}
                </blockquote>
                <div className="found-top">
                  <label className="switch">
                    <input type="checkbox" name={`${i}.keep`} defaultChecked />
                    <span>I own this</span>
                  </label>
                  {mine.length > 0 && (
                    <div className="field">
                      <label htmlFor={`target-${i}`}>New or already here?</label>
                      <select id={`target-${i}`} name={`${i}.target`} defaultValue={matchId ?? "new"}>
                        <option value="new">Add as new</option>
                        {mine.map((m) => (
                          <option key={m.id} value={m.id}>
                            Update {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <InvestmentFields start={input} prefix={`${i}.`} today={today} />
              </fieldset>
            ))}
          </ActionForm>
        </section>
      )}
      {actions}
    </>
  );
}
