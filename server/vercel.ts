// Entry point for Vercel. The whole /api surface runs as one Vercel Function.
// The database tables are created during the build (see scripts/build-vercel.mjs), not here.
import type { IncomingMessage, ServerResponse } from "node:http";

type Handler = (req: IncomingMessage, res: ServerResponse) => void;
let handler: Handler;

if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
  handler = (_req, res) => {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ message: "Setup is not finished: the database is not connected yet." }));
  };
} else {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  handler = (require("./app") as typeof import("./app")).createApp();
}

export default handler;
