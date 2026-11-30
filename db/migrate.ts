import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

dotenv.config({ path: [".env.local", ".env"] });

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL wajib diisi sebelum menjalankan migrasi.");
  }

  const sql = postgres(databaseUrl, { prepare: false, max: 1 });
  const db = drizzle(sql);

  try {
    const migrationsFolder = path.join(process.cwd(), "db", "migrations");
    console.log("[migrate] Menjalankan Drizzle migrations...");
    await migrate(db, { migrationsFolder });

    const rlsPath = path.join(process.cwd(), "db", "rls_triggers_storage.sql");
    const rlsSql = await fs.readFile(rlsPath, "utf8");
    console.log("[migrate] Menerapkan RLS, trigger profiles, dan Storage bucket...");
    await sql.unsafe(rlsSql);

    console.log("[migrate] Selesai.");
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error("[migrate] Error:", err);
  process.exit(1);
});
