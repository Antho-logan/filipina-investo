import type { Metadata } from "next";
import { AskBox } from "@/components/ask-box";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Ask Tarsi" };

export default async function AskPage() {
  await requireUser();
  return (
    <>
      <h1>Ask Tarsi</h1>
      <p className="lead">No question is silly. Tarsi knows your investments and the papers you gave.</p>
      <section className="card">
        <AskBox />
        <p className="fine">Your question and a summary of your investments go to Claude, the AI made by Anthropic, directly or through OpenCode, depending on your key. Tarsi can be wrong, so check big things with your bank or a grown-up you trust.</p>
      </section>
    </>
  );
}
