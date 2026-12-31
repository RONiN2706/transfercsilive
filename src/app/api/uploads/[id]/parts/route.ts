import { UploadPartCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { and, eq } from "drizzle-orm";
import { parts } from "@/db/schema";
import { db, r2, Bucket, route, ownFile, HttpError } from "@/lib/server";
import { listParts } from "@/lib/r2parts";

export const GET = route(async (_req, userId, id) => {
  const f = await ownFile(id, userId);
  return { done: f.status === "ready" ? [] : (await listParts(f.id, f.uploadId)).map((p) => p.PartNumber), ready: f.status === "ready" };
});

// Records the chunk hash, then signs a URL for that one part
export const POST = route(async (req, userId, id) => {
  const f = await ownFile(id, userId);
  const { partNumber, sha256 } = await req.json();
  if (f.status !== "uploading" || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > Math.ceil(f.size / f.partSize) || !/^[0-9a-f]{64}$/.test(sha256))
    throw new HttpError(400, "Invalid part");
  await db.insert(parts).values({ fileId: id, partNumber, sha256 }).onConflictDoNothing();
  const [saved] = await db.select().from(parts).where(and(eq(parts.fileId, id), eq(parts.partNumber, partNumber)));
  if (saved.sha256 !== sha256) throw new HttpError(409, "This file differs from the one you started uploading");
  const url = await getSignedUrl(r2, new UploadPartCommand({ Bucket, Key: id, UploadId: f.uploadId, PartNumber: partNumber }), { expiresIn: 600 });
  return { url };
});
