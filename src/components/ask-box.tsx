"use client";

import { useEffect, useRef, useState } from "react";
import { askTarsi } from "@/app/actions";
import type { Turn } from "@/lib/reader";
import { Tarsi } from "./tarsi";

const IDEAS = ["How am I doing overall?", "Which one could drop the most?", "What happens if I need the money tomorrow?", "What is a dividend?"];

export function AskBox() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [chatId] = useState(() => crypto.randomUUID());
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (turns.length > 0) end.current?.scrollIntoView({ block: "nearest" });
  }, [turns, busy]);

  async function ask(question: string) {
    const asked = question.trim();
    if (!asked || busy) return;
    // Keep the conversation short enough to send: the last 14 turns, starting with a question.
    const next: Turn[] = [...turns, { role: "user", text: asked }];
    setTurns(next);
    setText("");
    setBusy(true);
    setProblem(null);
    try {
      const result = await askTarsi(chatId, next.slice(-15));
      if ("answer" in result) setTurns([...next, { role: "assistant", text: result.answer }]);
      else {
        setProblem(result.error);
        setTurns(turns);
        setText(asked);
      }
    } catch {
      setProblem("Tarsi could not answer. Check that the app is still running.");
      setTurns(turns);
      setText(asked);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ask">
      <div className="talk" aria-live="polite">
        {turns.length === 0 && (
          <div className="ideas">
            {IDEAS.map((idea) => (
              <button key={idea} type="button" className="idea" onClick={() => void ask(idea)} disabled={busy}>
                {idea}
              </button>
            ))}
          </div>
        )}
        {turns.map((turn, i) => (
          <div key={i} className={`bubble ${turn.role}`}>
            {turn.text.split(/\n{2,}/).map((part, j) => (
              <p key={j}>{part}</p>
            ))}
          </div>
        ))}
        {busy && (
          <div className="thinking">
            <Tarsi mood="reading" size={72} /> Tarsi is thinking…
          </div>
        )}
        <div ref={end} />
      </div>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <form
        className="ask-row"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
      >
        <input aria-label="Your question" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Ask anything about your investments" />
        <button className="button" type="submit" disabled={busy || !text.trim()}>
          Ask
        </button>
      </form>
    </div>
  );
}
