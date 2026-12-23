import "server-only";
import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const COOKIE = "investo_session";
const SESSION_MS = 30 * 24 * 3600_000;
const FAIL_WINDOW_MS = 15 * 60_000;
const MAX_FAILS = 8;

export interface User {
  id: string;
  name: string;
  email: string;
}

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  const expected = Buffer.from(hash, "hex");
  const actual = await scrypt(password, Buffer.from(salt, "hex"), expected.length);
  return timingSafeEqual(expected, actual);
}

const DUMMY = `${"00".repeat(16)}:${"00".repeat(64)}`;

export type LoginResult = { ok: true; userId: string } | { ok: false; reason: "wrong" | "slow_down" };

export async function checkLogin(email: string, password: string): Promise<LoginResult> {
  const now = Date.now();
  db().prepare("DELETE FROM login_fails WHERE at < ?").run(now - FAIL_WINDOW_MS);
  const fails = db().prepare("SELECT count(*) AS n FROM login_fails WHERE email = ?").get(email) as { n: number };
  if (fails.n >= MAX_FAILS) return { ok: false, reason: "slow_down" };
  const row = db().prepare("SELECT id, password FROM users WHERE email = ?").get(email) as
    | { id: string; password: string }
    | undefined;
  const good = await passwordMatches(password, row?.password ?? DUMMY);
  if (!row || !good) {
    db().prepare("INSERT INTO login_fails (email, at) VALUES (?, ?)").run(email, now);
    return { ok: false, reason: "wrong" };
  }
  db().prepare("DELETE FROM login_fails WHERE email = ?").run(email);
  return { ok: true, userId: row.id };
}

/** Returns the new user's id, or null when the email is already used. */
export async function createUser(name: string, email: string, password: string): Promise<string | null> {
  const id = randomUUID();
  const hash = await hashPassword(password);
  const result = db()
    .prepare("INSERT OR IGNORE INTO users (id, name, email, password, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, name, email, hash, Date.now());
  return result.changes === 1 ? id : null;
}

export async function startSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  db().prepare("DELETE FROM sessions WHERE expires_at < ?").run(now);
  db().prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(sha(token), userId, now + SESSION_MS);
  const https = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: https,
    path: "/",
    maxAge: SESSION_MS / 1000,
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token));
  store.delete(COOKIE);
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = db()
    .prepare(
      "SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
    )
    .get(sha(token), Date.now()) as User | undefined;
  return row ?? null;
});

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}
