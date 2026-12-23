import fs from "node:fs/promises";
import { currentUser } from "@/lib/auth";
import { getPaper, paperPath } from "@/lib/store";

export async function GET(_request: Request, context: RouteContext<"/api/papers/[id]/file">) {
  const user = await currentUser();
  const paper = user ? getPaper(user.id, (await context.params).id) : null;
  if (!paper) return new Response("Not found", { status: 404 });
  const bytes = await fs.readFile(paperPath(paper.id));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": paper.mime === "text/plain" ? "text/plain; charset=utf-8" : paper.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(paper.filename)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
