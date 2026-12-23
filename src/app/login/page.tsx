import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { logIn } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Door } from "@/components/door";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/home");
  return (
    <Door title="Log in">
      <ActionForm action={logIn} submit="Log in" busy="Opening…" className="stack">
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
      </ActionForm>
      <p>
        First time here? <Link href="/signup">Make an account</Link>
      </p>
    </Door>
  );
}
