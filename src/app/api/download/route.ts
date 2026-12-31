import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { and, asc, eq, gt, lt, sql } from "drizzle-orm";
import { files, parts, downloads } from "@/db/schema";
import { db, r2, Bucket, route, hashCode, rateLimit, HttpError } from "@/lib/server";

export const POST = (req: Request) => route(async (r, userId) => {
  rateLimit(userId, 20);
  const { code } = await r.json();
  const [f] = await db.select().from(files).where(and(eq(files.codeHash, hashCode(String(code))), gt(files.codeExpiresAt, new Date())));
  if (!f) throw new HttpError(404, "That code is wrong or expired");

  // Each receiver counts once, so retries and URL refreshes are free
  await db.transaction(async (tx) => {
    const [first] = await tx.insert(downloads).values({ fileId: f.id, userId }).onConflictDoNothing().returning();
    if (!first) return;
    const [ok] = await tx.update(files).set({ downloadCount: sql`${files.downloadCount} + 1` })
      .where(and(eq(files.id, f.id), lt(files.downloadCount, files.maxDownloads))).returning();
    if (!ok) throw new HttpError(403, "Download limit reached");
  });

  const hashes = await db.select().from(parts).where(eq(parts.fileId, f.id)).orderBy(asc(parts.partNumber));
  const extension = f.name.toLowerCase().split(".").pop();
  const extensionTypes: Record<string, string> = {
    mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska",
    mp3: "audio/mpeg", wav: "audio/wav", jpg: "image/jpeg", jpeg: "image/jpeg",
    png: "image/png", gif: "image/gif", webp: "image/webp", pdf: "application/pdf",
    json: "application/json", csv: "text/csv", txt: "text/plain", zip: "application/zip",
  };
  const mimeType = f.mimeType === "application/octet-stream" ? (extensionTypes[extension || ""] || f.mimeType) : f.mimeType;
  const url = await getSignedUrl(r2, new GetObjectCommand({
    Bucket,
    Key: f.id,
    ResponseContentType: mimeType,
    ResponseContentDisposition: `attachment; filename="${f.name.replace(/[\r\n"]/g, "_")}"`
  }), { expiresIn: 300 });
  return { name: f.name, mimeType, size: f.size, partSize: f.partSize, hashes: hashes.map((h) => h.sha256), url };
})(req, { params: Promise.resolve({ id: "" }) });
