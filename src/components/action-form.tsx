"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import type { FormState } from "@/app/actions";

/** A form that keeps what was typed when something is wrong. */
export function ActionForm({
  action,
  submit,
  busy,
  children,
  className,
}: {
  action: (previous: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  busy: string;
  children: ReactNode;
  className?: string;
}) {
  const [state, run, pending] = useActionState(action, { error: null });
  return (
    <form
      className={className}
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
    >
      {children}
      {state.error && !pending && (
        <p className="problem" role="alert">
          {state.error}
        </p>
      )}
      <button className="button" type="submit" disabled={pending}>
        {pending ? busy : submit}
      </button>
    </form>
  );
}
