import Link from "next/link";
import type { ReactNode } from "react";
import { logOut } from "@/app/actions";
import { Nav } from "@/components/nav";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireUser();
  return (
    <>
      <header className="top">
        <Link href="/home" className="brand">
          Filipina Investo
        </Link>
        <Nav />
        <form action={logOut}>
          <button className="link-button" type="submit">
            Log out
          </button>
        </form>
      </header>
      <main className="page">{children}</main>
      <footer className="foot">Filipina Investo explains and does what-if sums. It does not tell you what to buy or sell. <Link href="/brain">Tarsi&apos;s brain</Link></footer>
    </>
  );
}
