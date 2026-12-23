import { createHash } from "node:crypto";
import { after, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { checkFile, MAX_FILE_BYTES } from "@/lib/files";
import { listPapers, processPaper, savePaper } from "@/lib/store";

export const maxDuration = 800;

const MAX_FILES = 10;

function fromThisSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  return !!origin && !!host && URL.canParse(origin) && new URL(origin).host === host;
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  if (!fromThisSite(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_FILES * MAX_FILE_BYTES + 1_000_000)
    return NextResponse.json({ error: "That is too much at once. Drop fewer papers." }, { status: 413 });

  let files: File[];
  try {
    files = (await request.formData()).getAll("papers").filter((f): f is File => f instanceof File);
  } catch {
    return NextResponse.json({ error: "The upload broke off. Try again." }, { status: 400 });
  }
  if (files.length === 0) return NextResponse.json({ error: "No papers arrived." }, { status: 400 });
  if (files.length > MAX_FILES) return NextResponse.json({ error: `Drop up to ${MAX_FILES} papers at a time.` }, { status: 400 });

  const results: { filename: string; id?: string; error?: string }[] = [];
  const fresh: string[] = [];
  for (const file of files) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const check = checkFile(file.name, bytes);
    if (!check.ok) {
      results.push({ filename: file.name, error: check.error });
      continue;
    }
    const sha = createHash("sha256").update(bytes).digest("hex");
    const saved = await savePaper(user.id, { filename: file.name, mime: check.mime, bytes, sha });
    if (saved.isNew) fresh.push(saved.id);
    results.push(saved.isNew ? { filename: file.name, id: saved.id } : { filename: file.name, id: saved.id, error: "You already gave Tarsi this paper." });
  }
  after(() => Promise.all(fresh.map(processPaper)));
  return NextResponse.json({ results });
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  return NextResponse.json({ papers: listPapers(user.id).map(({ id, status }) => ({ id, status })) });
}
