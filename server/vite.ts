import express, { type Express } from "express";
import fs from "node:fs";
import path from "node:path";

/** Development: serve the React app through Vite with live reload. */
export async function setupVite(app: Express) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    configFile: path.resolve(process.cwd(), "vite.config.ts"),
    server: { middlewareMode: true, allowedHosts: true },
    appType: "custom",
  });
  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    try {
      const template = await fs.promises.readFile(path.resolve(process.cwd(), "client/index.html"), "utf-8");
      res.status(200).set({ "Content-Type": "text/html" }).end(await vite.transformIndexHtml(req.originalUrl, template));
    } catch (err) {
      vite.ssrFixStacktrace(err as Error);
      next(err);
    }
  });
}

/** Production: serve the built files. */
export function serveStatic(app: Express) {
  const dist = path.resolve(process.cwd(), "dist/public");
  if (!fs.existsSync(dist)) throw new Error("Build the app first with: npm run build");
  app.use(express.static(dist, { index: false, maxAge: "1h" }));
  app.use("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}
