import type { Express, NextFunction, Request, Response } from "express";
import session from "express-session";
import connectPg from "connect-pg-simple";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { db, pool } from "./db";
import { env, isProduction } from "./env";
import { restaurants, users, type Restaurant, type User } from "@shared/schema";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function setupSessions(app: Express) {
  if (isProduction) app.set("trust proxy", 1);
  const PgStore = connectPg(session);
  app.use(
    session({
      store: new PgStore({ pool, tableName: "session", createTableIfMissing: false }),
      name: "tmc.sid",
      secret: env.sessionSecret || randomBytes(32).toString("hex"),
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: isProduction,
        maxAge: 1000 * 60 * 60 * 24 * 30,
      },
    }),
  );
}

export type AuthContext = { user: User; restaurant: Restaurant };

export async function loadContext(req: Request): Promise<AuthContext | null> {
  const userId = req.session.userId;
  if (!userId) return null;
  const [row] = await db
    .select({ user: users, restaurant: restaurants })
    .from(users)
    .innerJoin(restaurants, eq(users.restaurantId, restaurants.id))
    .where(eq(users.id, userId));
  return row ?? null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  loadContext(req)
    .then((ctx) => {
      if (!ctx) return res.status(401).json({ message: "Please log in." });
      res.locals.ctx = ctx;
      next();
    })
    .catch(next);
}

export function requireAdmin(_req: Request, res: Response, next: NextFunction) {
  const ctx = res.locals.ctx as AuthContext | undefined;
  if (!ctx?.user.isAdmin) return res.status(403).json({ message: "Admins only." });
  next();
}

export function ctxOf(res: Response): AuthContext {
  return res.locals.ctx as AuthContext;
}

export function logIn(req: Request, userId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      req.session.save((err2) => (err2 ? reject(err2) : resolve()));
    });
  });
}
