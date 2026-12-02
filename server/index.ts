// Entry point for an always-on server (your own computer, Replit, Render, Railway and similar).
// Vercel uses server/vercel.ts instead.
import { env, isProduction } from "./env";
import { runMigrations } from "./db";
import { createApp } from "./app";
import { startJobs } from "./routes";
import { seed } from "./seed";
import { serveStatic, setupVite } from "./vite";

async function main() {
  await runMigrations();
  await seed();

  const app = createApp();
  if (isProduction) serveStatic(app);
  else await setupVite(app);

  app.listen(env.port, "0.0.0.0", () => {
    console.log(`Taste Makers Club is running at ${env.baseUrl} (port ${env.port})`);
  });
  startJobs();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
