import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signUp } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Door } from "@/components/door";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Make an account" };

export default async function SignupPage() {
  if (await currentUser()) redirect("/home");
  return (
    <Door title="Make an account">
      <ActionForm action={signUp} submit="Make my account" busy="Making it…" className="stack">
        <div className="field">
          <label htmlFor="name">Your first name</label>
          <input id="name" name="name" autoComplete="given-name" maxLength={60} required />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={200} required aria-describedby="password-hint" />
          <span id="password-hint" className="fine">
            At least 10 characters. Write it down somewhere safe: it cannot be reset by email yet.
          </span>
        </div>
      </ActionForm>
      <p>
        Already have one? <Link href="/login">Log in</Link>
      </p>
    </Door>
  );
}
