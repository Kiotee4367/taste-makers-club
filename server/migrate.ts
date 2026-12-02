// Creates or updates the database tables, then loads the pricing plans, admin account and demo data.
// Run with: npm run db:migrate
import { pool, runMigrations } from "./db";
import { seed } from "./seed";

runMigrations()
  .then(seed)
  .then(() => pool.end())
  .then(() => console.log("Database is up to date."))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
