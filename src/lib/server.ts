import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq } from "drizzle-orm";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { S3Client } from "@aws-sdk/client-s3";
import { createHash, randomInt } from "node:crypto";
import * as schema from "@/db/schema";

export const db = drizzle(process.env.DATABASE_URL!, { schema });
export const auth = betterAuth({session: { cookieCache: { enabled: true, maxAge: 300 } }, database: drizzleAdapter(db, { provider: "pg", schema }), emailAndPassword: { enabled: true } });
export const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
  requestChecksumCalculation: "WHEN_REQUIRED",
});
export const Bucket = process.env.R2_BUCKET!;

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

type Ctx = { params: Promise<any> };
export const route = (fn: (req: Request, userId: string, id: string) => Promise<unknown>) =>
  async (req: Request, ctx: Ctx) => {
    try {
      const s = await auth.api.getSession({ headers: req.headers });
      if (!s) throw new HttpError(401, "Sign in first");
      return Response.json(await fn(req, s.user.id, (await ctx.params)?.id));
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
    }
  };

export async function ownFile(id: string, userId: string) {
  const [f] = await db.select().from(schema.files).where(and(eq(schema.files.id, id), eq(schema.files.ownerId, userId)));
  if (!f) throw new HttpError(404, "File not found");
  return f;
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newCode = () => Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
export const hashCode = (c: string) => createHash("sha256").update(c.trim().toUpperCase()).digest("hex");

// Per-process only. Move to Postgres or Redis before running several instances.
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max = 10) {
  const now = Date.now();
  let h = hits.get(key);
  if (!h || h.reset < now) hits.set(key, (h = { n: 0, reset: now + 60_000 }));
  if (++h.n > max) throw new HttpError(429, "Too many attempts. Wait a minute.");
}
