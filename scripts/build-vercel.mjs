// Builds the app for Vercel using Vercel's Build Output format:
//   .vercel/output/static              the website (React app)
//   .vercel/output/functions/api.func  the server (Express), bundled into one file
//   .vercel/output/config.json         routing and scheduled jobs
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });
const out = ".vercel/output";

run("npx vite build");

if (process.env.DATABASE_URL || process.env.POSTGRES_URL) {
  run("npx tsx server/migrate.ts");
} else {
  console.warn("\nWARNING: no DATABASE_URL is set, so the database was not set up. The site will load, but sign-ups and logins will not work until a database is connected.\n");
}

rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/functions/api.func`, { recursive: true });
cpSync("dist/public", `${out}/static`, { recursive: true });

await build({
  entryPoints: ["server/vercel.ts"],
  outfile: `${out}/functions/api.func/index.js`,
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  external: ["pg-native"],
  footer: { js: "module.exports = module.exports.default;" },
  logLevel: "info",
});

writeFileSync(`${out}/functions/api.func/package.json`, JSON.stringify({ type: "commonjs" }));
writeFileSync(
  `${out}/functions/api.func/.vc-config.json`,
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.js", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 60 }, null, 2),
);
writeFileSync(
  `${out}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: "/api/(.*)", dest: "/api" },
        { src: "/assets/(.*)", headers: { "cache-control": "public, max-age=31536000, immutable" }, continue: true },
        { handle: "filesystem" },
        { src: "/(.*)", dest: "/index.html" },
      ],
      crons: [
        { path: "/api/cron/campaigns", schedule: "*/5 * * * *" },
        { path: "/api/cron/birthdays", schedule: "0 16 * * *" },
      ],
    },
    null,
    2,
  ),
);
console.log("Vercel build output is ready.");
