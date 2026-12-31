import { eq } from "drizzle-orm";
import { files } from "@/db/schema";
import { db, route, ownFile, newCode, hashCode, HttpError } from "@/lib/server";

export const POST = route(async (_req, userId, id) => {
  const f = await ownFile(id, userId);
  if (f.status !== "ready") throw new HttpError(409, "Finish the upload first");
  const code = newCode();
  await db.update(files).set({ codeHash: hashCode(code), codeExpiresAt: new Date(Date.now() + 86_400_000) }).where(eq(files.id, id));
  return { code };
});

export const DELETE = route(async (_req, userId, id) => {
  await ownFile(id, userId);
  await db.update(files).set({ codeHash: null, codeExpiresAt: null }).where(eq(files.id, id));
  return { ok: true };
});