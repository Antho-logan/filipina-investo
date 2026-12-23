"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

function Yes({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="button danger small" type="submit" disabled={pending}>
      {pending ? "Deleting…" : label}
    </button>
  );
}

/** Asks once more before something is deleted for good. */
export function ConfirmButton({
  action,
  id,
  label,
  question,
}: {
  action: (form: FormData) => Promise<void>;
  id: string;
  label: string;
  question: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className="link-button" type="button" onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  return (
    <form action={action} className="confirm">
      <input type="hidden" name="id" value={id} />
      <span>{question}</span>
      <Yes label="Yes, delete" />
      <button className="button quiet small" type="button" onClick={() => setAsking(false)}>
        Keep it
      </button>
    </form>
  );
}
