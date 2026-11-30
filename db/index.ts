import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type DbInstance = PostgresJsDatabase<typeof schema>;

declare global {
  var __cobainDb: DbInstance | undefined;
}

export function hasDatabaseUrl(): boolean {
  return Boolean(
    process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0
  );
}

export function getDb(): DbInstance {
  if (!hasDatabaseUrl()) {
    throw new Error("DATABASE_URL is not configured");
  }

  if (!globalThis.__cobainDb) {
    // prepare: false is required for Supabase Supavisor transaction pooler (port 6543);
    // low max + idle_timeout prevents serverless instances from exhausting pooler slots.
    const sqlClient = postgres(process.env.DATABASE_URL!, {
      prepare: false,
      max: 3,
      idle_timeout: 20,
      connect_timeout: 10,
    });
    globalThis.__cobainDb = drizzle(sqlClient, { schema });
  }

  return globalThis.__cobainDb;
}
