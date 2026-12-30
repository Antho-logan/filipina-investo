import "server-only";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

export const DATA_DIR = path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || "data");
export const PAPERS_DIR = path.join(DATA_DIR, "papers");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS login_fails (email TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS papers (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, sha TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('reading','review','done','failed')),
  error TEXT, result TEXT, started_at INTEGER NOT NULL, created_at INTEGER NOT NULL,
  UNIQUE (user_id, sha)
);
CREATE TABLE IF NOT EXISTS investments (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, kind TEXT NOT NULL, institution TEXT, ticker TEXT, currency TEXT NOT NULL,
  units REAL, invested REAL, value REAL, rate REAL, maturity_date TEXT, value_date TEXT NOT NULL,
  note TEXT, example INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS investments_user ON investments(user_id);
CREATE TABLE IF NOT EXISTS value_log (
  investment_id TEXT NOT NULL REFERENCES investments(id) ON DELETE CASCADE,
  date TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (investment_id, date)
);
CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, json TEXT NOT NULL, at INTEGER NOT NULL);
`;

const holder = globalThis as unknown as { __investoDb?: Database.Database };

export function db(): Database.Database {
  if (!holder.__investoDb) {
    fs.mkdirSync(PAPERS_DIR, { recursive: true, mode: 0o700 });
    const file = path.join(DATA_DIR, "investo.db");
    const connection = new Database(file);
    fs.chmodSync(file, 0o600);
    connection.pragma("journal_mode = WAL");
    connection.pragma("foreign_keys = ON");
    connection.exec(SCHEMA);
    const columns = connection.pragma("table_info(investments)") as { name: string }[];
    if (!columns.some((c) => c.name === "details")) connection.exec("ALTER TABLE investments ADD COLUMN details TEXT");
    const people = connection.pragma("table_info(users)") as { name: string }[];
    if (!people.some((c) => c.name === "models")) connection.exec("ALTER TABLE users ADD COLUMN models TEXT");
    holder.__investoDb = connection;
  }
  return holder.__investoDb;
}
