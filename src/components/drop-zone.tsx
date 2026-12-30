"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { Tarsi } from "./tarsi";

interface Outcome {
  filename: string;
  id?: string;
  error?: string;
}

export function DropZone({ goes }: { goes: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [near, setNear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<Outcome[]>([]);

  async function send(files: File[]) {
    if (files.length === 0 || busy) return;
    setBusy(true);
    setProblems([]);
    const body = new FormData();
    files.forEach((file) => body.append("papers", file));
    try {
      const response = await fetch("/api/papers", { method: "POST", body });
      const data = (await response.json()) as { results?: Outcome[]; error?: string };
      if (!data.results) {
        setProblems([{ filename: "", error: data.error ?? "The upload did not work. Try again." }]);
        return;
      }
      const failed = data.results.filter((r) => r.error);
      setProblems(failed);
      const saved = data.results.filter((r) => r.id);
      if (failed.length === 0 && saved.length === 1) router.push(`/papers/${saved[0].id}`);
      else if (failed.length === 0) router.push("/papers");
      router.refresh();
    } catch {
      setProblems([{ filename: "", error: "The upload did not work. Check that the app is still running and try again." }]);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const over = (event: DragEvent, change: number) => {
    event.preventDefault();
    depth.current = Math.max(0, depth.current + change);
    setNear(depth.current > 0);
  };

  return (
    <div>
      <div
        className="drop"
        data-near={near}
        onDragEnter={(e) => over(e, 1)}
        onDragLeave={(e) => over(e, -1)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          depth.current = 0;
          setNear(false);
          void send([...e.dataTransfer.files]);
        }}
      >
        <Tarsi mood={near ? "hungry" : busy ? "reading" : "happy"} size={132} />
        <div>
          <h2>{near ? "Yum, let go!" : busy ? "Taking your paper" : "Feed Tarsi a paper"}</h2>
          <p>Drop bank, broker or insurance papers here. PDF, photo or CSV, up to 20 MB each.</p>
          <button className="button" type="button" disabled={busy} onClick={() => input.current?.click()}>
            Choose papers
          </button>
          <input
            ref={input}
            type="file"
            aria-label="Choose papers"
            multiple
            hidden
            accept=".pdf,.jpg,.jpeg,.png,.webp,.csv,.txt"
            onChange={(e) => void send([...(e.target.files ?? [])])}
          />
          <p className="fine">
            To read a paper, the app sends it {goes}. <Link href="/brain">Change</Link>. The copy it keeps stays on this computer.
          </p>
        </div>
      </div>
      {problems.length > 0 && (
        <ul className="problems" role="alert">
          {problems.map((p) => (
            <li key={p.filename + p.error}>
              {p.filename && <strong>{p.filename}: </strong>}
              {p.error}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
