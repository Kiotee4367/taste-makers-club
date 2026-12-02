import express from "express";
import { setupSessions } from "./auth";
import { registerRoutes } from "./routes";

/** Builds the web server: security headers, sessions and every /api route. */
export function createApp() {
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
  return app;
}
