"use client";

import { Tarsi } from "@/components/tarsi";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="empty">
      <Tarsi mood="oops" size={170} />
      <h1>Oops, Tarsi tripped.</h1>
      <p>Your papers and numbers are safe. Try loading this page again.</p>
      <button className="button" type="button" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
