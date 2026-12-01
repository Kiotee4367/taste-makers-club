import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";
import { env } from "./env";
import * as schema from "@shared/schema";

export const pool = new pg.Pool({ connectionString: env.databaseUrl });
export const db = drizzle(pool, { schema });

export async function runMigrations() {
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "migrations") });
}
