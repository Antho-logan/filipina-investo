import type { ReactNode } from "react";
import { Tarsi } from "./tarsi";

/** The pink front door shared by log in and sign up. */
export function Door({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="door">
      <div className="door-words">
        <p className="brand">Filipina Investo</p>
        <h1>Your investments, explained like you&apos;re 15.</h1>
        <p>Drop in the papers from your bank, broker or insurance. Tarsi tells you what they say, how you are doing and what the years ahead could look like.</p>
      </div>
      <div className="door-card-wrap">
        <div className="peek">
          <Tarsi size={210} paws />
        </div>
        <section className="card door-card">
          <h2>{title}</h2>
          {children}
        </section>
      </div>
    </main>
  );
}
