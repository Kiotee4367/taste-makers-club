import express from "express";
import { env, isProduction } from "./env";
import { runMigrations } from "./db";
import { setupSessions } from "./auth";
import { registerRoutes, startJobs } from "./routes";
import { seed } from "./seed";
import { serveStatic, setupVite } from "./vite";

async function main() {
  await runMigrations();
  await seed();

  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app.use(express.json({ limit: "2mb" }));
  setupSessions(app);
  registerRoutes(app);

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
