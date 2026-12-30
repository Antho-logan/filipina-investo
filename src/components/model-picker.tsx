"use client";

import { useState } from "react";
import type { Model } from "@/lib/models";

const PLANS = [
  { plan: "go", label: "OpenCode Go plan" },
  { plan: "payg", label: "Pay as you go" },
] as const;

/** A guess for a few pages: 20,000 tokens in, 8,000 out. A question is smaller. */
function price(model: Model, use: string): string {
  const [tokensIn, tokensOut] = use === "papers" ? [20_000, 8_000] : [8_000, 1_500];
  const dollars = (tokensIn * model.priceIn + tokensOut * model.priceOut) / 1_000_000;
  return `${dollars < 0.01 ? "less than $0.01" : `about $${dollars.toFixed(2)}`} per ${use === "papers" ? "paper" : "question"}`;
}

export function ModelPicker({ name, label, hint, models, chosen }: { name: string; label: string; hint: string; models: Model[]; chosen: string }) {
  const [value, setValue] = useState(models.some((m) => m.key === chosen) ? chosen : "");
  const model = models.find((m) => m.key === value);
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <select id={name} name={name} value={value} required aria-describedby={`${name}-about`} onChange={(e) => setValue(e.target.value)}>
        {!model && <option value="">Choose a model</option>}
        {PLANS.map(({ plan, label: group }) => {
          const inPlan = models.filter((m) => m.plan === plan);
          return (
            inPlan.length > 0 && (
              <optgroup key={plan} label={group}>
                {inPlan.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.name}
                    {m.learns ? " (learns from what you send)" : plan === "payg" ? ` (${price(m, name)})` : ""}
                  </option>
                ))}
              </optgroup>
            )
          );
        })}
      </select>
      <div id={`${name}-about`} className="fine">
        <p>{hint}</p>
        {model && (
          <p>
            {model.plan === "go" ? "Part of the Go plan." : `Costs ${price(model, name)}.`}
            {model.forgets === true && " The maker keeps nothing you send."}
            {model.forgets === false && !model.learns && " The maker keeps what you send for a while, usually 30 days, but does not learn from it."}
          </p>
        )}
        {model?.learns && (
          <p className="problem" role="alert">
            This model&apos;s maker may learn from what you send. Better not use it for your money papers.
          </p>
        )}
      </div>
    </div>
  );
}
