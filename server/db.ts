import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";
import { env } from "./env";
import * as schema from "@shared/schema";

const url = new URL(env.databaseUrl);
const local = ["localhost", "127.0.0.1"].includes(url.hostname);
// Hosted databases need an encrypted connection. If the address says how (sslmode=...), that wins.
const ssl = local || url.searchParams.has("sslmode") ? undefined : { rejectUnauthorized: false };

export const pool = new pg.Pool({ connectionString: env.databaseUrl, ssl, max: env.onVercel ? 3 : 10 });
export const db = drizzle(pool, { schema });

export async function runMigrations() {
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "migrations") });
}
