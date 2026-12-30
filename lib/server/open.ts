import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { simpleDb, type Db } from "./db.ts";
import { supabaseDb } from "./supabase.ts";

const FILE = ".data/db.json";

function fileDb(): Db {
  // Every call reads and writes in one go, without waiting in between, so calls can't overlap.
  return simpleDb(
    () => {
      try {
        return JSON.parse(readFileSync(FILE, "utf8"));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return { groups: {}, keys: [] };
        throw e; // a damaged file should be noticed, not replaced
      }
    },
    (t) => {
      mkdirSync(".data", { recursive: true });
      writeFileSync(FILE, JSON.stringify(t));
    },
  );
}

let db: Db | undefined;

/** Supabase when it's set up; otherwise a file on this computer, for development only. */
export function openDb(): Db {
  if (db) return db;
  const { SUPABASE_URL, SUPABASE_SECRET_KEY, NODE_ENV } = process.env;
  if (SUPABASE_URL && SUPABASE_SECRET_KEY) db = supabaseDb(SUPABASE_URL, SUPABASE_SECRET_KEY);
  else if (NODE_ENV === "production") throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY.");
  else db = fileDb();
  return db;
}
