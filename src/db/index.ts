import { drizzle } from "drizzle-orm/postgres-js";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgresJs from "postgres";
import * as schema from "./schema";

const postgres =
  typeof postgresJs === "function"
    ? postgresJs
    : (postgresJs as { default: typeof postgresJs }).default;

export type Db = PostgresJsDatabase<typeof schema>;

let _db: Db | null = null;

function withSsl(url: string): string {
  if (/sslmode=/i.test(url)) return url;
  if (/localhost|127\.0\.0\.1/.test(url)) return url;
  return url.includes("?") ? `${url}&sslmode=require` : `${url}?sslmode=require`;
}

/** Lazy DB client — avoids crashing the process at import if DATABASE_URL is missing. */
export function getDb(): Db {
  if (_db) return _db;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  const client = postgres(withSsl(connectionString), {
    prepare: false,
    max: 10,
  });
  _db = drizzle(client, { schema });
  return _db;
}

/** @deprecated use getDb() */
export const db = new Proxy({} as Db, {
  get(_target, prop, receiver) {
    return Reflect.get(getDb(), prop, receiver);
  },
});
