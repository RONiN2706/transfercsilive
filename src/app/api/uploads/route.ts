import { AbortMultipartUploadCommand, CreateMultipartUploadCommand } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { files } from "@/db/schema";
import { db, r2, Bucket, route, HttpError } from "@/lib/server";

const MiB = 1024 * 1024;

const mimeFromName = (name: string) => {
  const extension = name.toLowerCase().split(".").pop();
  return ({
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    mkv: "video/x-matroska",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    webp: "image/webp",
    pdf: "application/pdf",
    json: "application/json",
    csv: "text/csv",
    txt: "text/plain",
    zip: "application/zip",
  } as Record<string, string>)[extension || ""];
};

export const POST = route(async (req, userId) => {
  const { name, mimeType, size, fingerprint } = await req.json();
  if (typeof name !== "string" || !name || typeof fingerprint !== "string" || !Number.isSafeInteger(size) || size <= 0 || size > 5 * 1024 * MiB)
    throw new HttpError(400, "Choose a file between 1 byte and 5 GiB");
  const safeMimeType = typeof mimeType === "string" && mimeType !== "application/octet-stream" && /^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/.test(mimeType)
    ? mimeType.slice(0, 255)
    : mimeFromName(name) || "application/octet-stream";
  const safeName = name.replace(/[\r\n"]/g, "_").slice(0, 255);
  const where = and(eq(files.ownerId, userId), eq(files.fingerprint, fingerprint));
  const [old] = await db.select().from(files).where(where);
  if (old) return { id: old.id, partSize: old.partSize };

  const id = crypto.randomUUID();
  const { UploadId } = await r2.send(new CreateMultipartUploadCommand({ Bucket, Key: id, ContentType: safeMimeType }));
  const [row] = await db.insert(files).values({ id, ownerId: userId, name: safeName, mimeType: safeMimeType, size, fingerprint, uploadId: UploadId!, partSize: 8 * MiB })
    .onConflictDoNothing().returning();
  if (row) return { id, partSize: row.partSize };
  // Lost a race with an identical request
  await r2.send(new AbortMultipartUploadCommand({ Bucket, Key: id, UploadId }));
  const [winner] = await db.select().from(files).where(where);
  return { id: winner.id, partSize: winner.partSize };
});
