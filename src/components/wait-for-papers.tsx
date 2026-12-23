"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Checks every few seconds and refreshes the page once a paper has been read. */
export function WaitForPapers({ ids }: { ids: string[] }) {
  const router = useRouter();
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    const waiting = new Set(key.split(","));
    const timer = setInterval(async () => {
      try {
        const response = await fetch("/api/papers", { cache: "no-store" });
        if (!response.ok) return;
        const { papers } = (await response.json()) as { papers: { id: string; status: string }[] };
        const still = papers.filter((p) => waiting.has(p.id) && p.status === "reading").length;
        if (still < waiting.size) router.refresh();
      } catch {
        // offline for a moment: the next round tries again
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [key, router]);
  return null;
}
