import type { Metadata } from "next";
import Link from "next/link";
import { saveInvestment } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { DropZone } from "@/components/drop-zone";
import { InvestmentFields } from "@/components/investment-fields";
import { KindSticker } from "@/components/kind-sticker";
import { requireUser } from "@/lib/auth";
import { whereItGoes } from "@/lib/models";
import { GROUP_IDS, GROUPS, isKind, KIND_IDS, KINDS } from "@/lib/kinds";
import { todayManila } from "@/lib/money";

export const metadata: Metadata = { title: "Add an investment" };

export default async function NewInvestmentPage(props: PageProps<"/investments/new">) {
  const user = await requireUser();
  const { line: goes } = await whereItGoes(user.id, "papers");
  const { kind } = await props.searchParams;
  if (typeof kind === "string" && isKind(kind))
    return (
      <>
        <header className="inv-head">
          <KindSticker kind={kind} />
          <div>
            <p className="fine">
              <Link href="/investments/new">Pick something else</Link>
            </p>
            <h1>Add {KINDS[kind].label}</h1>
          </div>
        </header>
        <p className="lead">{KINDS[kind].explain}</p>
        <section className="card">
          <ActionForm action={saveInvestment} submit="Save it" busy="Saving…" className="stack">
            <InvestmentFields start={{ kind }} today={todayManila()} />
          </ActionForm>
        </section>
      </>
    );
  return (
    <>
      <h1>Add something new</h1>
      <div className="card">
        <DropZone goes={goes} />
      </div>
      <h2>Or type it in. What is it?</h2>
      {GROUP_IDS.map((group) => (
        <section key={group}>
          <h3>{GROUPS[group].label}</h3>
          <ul className="picks">
            {KIND_IDS.filter((k) => KINDS[k].group === group).map((k) => (
              <li key={k}>
                <Link className="pick" href={`/investments/new?kind=${k}`}>
                  <KindSticker kind={k} />
                  <span>
                    <strong>{KINDS[k].label}</strong>
                    <span className="fine">{KINDS[k].short}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
