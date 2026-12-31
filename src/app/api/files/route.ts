import { desc, eq } from "drizzle-orm";
import { files } from "@/db/schema";
import { db, route } from "@/lib/server";

export const GET = (req: Request) => route(async (_r, userId) =>
  db.select({ id: files.id, name: files.name, size: files.size, status: files.status, downloads: files.downloadCount, expires: files.codeExpiresAt })
    .from(files).where(eq(files.ownerId, userId)).orderBy(desc(files.createdAt)),
)(req, { params: Promise.resolve({ id: "" }) });
