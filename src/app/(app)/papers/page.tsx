import type { Metadata } from "next";
import Link from "next/link";
import { DropZone } from "@/components/drop-zone";
import { WaitForPapers } from "@/components/wait-for-papers";
import { requireUser } from "@/lib/auth";
import { whereItGoes } from "@/lib/models";
import { formatDate, todayManila } from "@/lib/money";
import { listPapers } from "@/lib/store";

export const metadata: Metadata = { title: "Papers" };

const STATUS = {
  reading: ["Reading…", "sky"],
  review: ["Check the numbers", "butter"],
  done: ["Explained", "mint"],
  failed: ["Needs help", "pink"],
} as const;

export default async function PapersPage() {
  const user = await requireUser();
  const { line: goes } = await whereItGoes(user.id, "papers");
  const papers = listPapers(user.id);
  return (
    <>
      <h1>Your papers</h1>
      <WaitForPapers ids={papers.filter((p) => p.status === "reading").map((p) => p.id)} />
      <div className="card">
        <DropZone goes={goes} />
      </div>
      {papers.length > 0 && (
        <ul className="rows card">
          {papers.map((paper) => {
            const [label, tone] = STATUS[paper.status];
            return (
              <li key={paper.id}>
                <Link href={`/papers/${paper.id}`} className="row paper-row">
                  <span className="row-name">
                    <strong>{paper.result?.title ?? paper.filename}</strong>
                    <span className="fine">{paper.result?.headline ?? paper.error ?? `Added ${formatDate(todayManila(new Date(paper.createdAt)))}`}</span>
                  </span>
                  <span className={`tag tone-${tone}`}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
