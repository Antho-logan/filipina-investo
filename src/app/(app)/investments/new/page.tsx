import type { Metadata } from "next";
import { saveInvestment } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { InvestmentFields } from "@/components/investment-fields";
import { requireUser } from "@/lib/auth";
import { todayManila } from "@/lib/money";

export const metadata: Metadata = { title: "Add an investment" };

export default async function NewInvestmentPage() {
  await requireUser();
  return (
    <>
      <h1>Add an investment</h1>
      <section className="card">
        <ActionForm action={saveInvestment} submit="Save it" busy="Saving…" className="stack">
          <InvestmentFields start={{}} today={todayManila()} />
        </ActionForm>
      </section>
    </>
  );
}
