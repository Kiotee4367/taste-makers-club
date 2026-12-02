import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";
import { env } from "./env";
import * as schema from "@shared/schema";

const url = new URL(env.databaseUrl);
const local = ["localhost", "127.0.0.1"].includes(url.hostname);
const sslMode = url.searchParams.get("sslmode");
url.searchParams.delete("sslmode");
// Hosted databases get an encrypted connection. The certificate is not verified, because some hosts
// (Supabase's connection pooler, for one) sign theirs with a private authority that Node does not know.
const ssl = local || sslMode === "disable" ? undefined : { rejectUnauthorized: false };

export const pool = new pg.Pool({ connectionString: url.toString(), ssl, max: env.onVercel ? 3 : 10 });
export const db = drizzle(pool, { schema });

export async function runMigrations() {
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "migrations") });
}
