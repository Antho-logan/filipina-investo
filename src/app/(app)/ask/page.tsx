import type { Metadata } from "next";
import Link from "next/link";
import { AskBox } from "@/components/ask-box";
import { requireUser } from "@/lib/auth";
import { whereItGoes } from "@/lib/models";

export const metadata: Metadata = { title: "Ask Tarsi" };

export default async function AskPage() {
  const user = await requireUser();
  const { line } = await whereItGoes(user.id, "ask");
  return (
    <>
      <h1>Ask Tarsi</h1>
      <p className="lead">No question is silly. Tarsi knows your investments and the papers you gave.</p>
      <section className="card">
        <AskBox />
        <p className="fine">
          Your question and a summary of your investments go {line}. <Link href="/brain">Change</Link>. Tarsi can be wrong, so check big things with your bank or a grown-up you trust.
        </p>
      </section>
    </>
  );
}
