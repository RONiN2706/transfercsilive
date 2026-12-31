import { CompleteMultipartUploadCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { files } from "@/db/schema";
import { db, r2, Bucket, route, ownFile, HttpError } from "@/lib/server";
import { listParts } from "@/lib/r2parts";

export const POST = route(async (_req, userId, id) => {
  const f = await ownFile(id, userId);
  if (f.status === "ready") return { ok: true };
  try {
    const list = await listParts(id, f.uploadId);
    if (list.length !== Math.ceil(f.size / f.partSize) || list.reduce((n, p) => n + p.Size, 0) !== f.size)
      throw new HttpError(409, "Upload is incomplete. Select the file again to resume.");
    await r2.send(new CompleteMultipartUploadCommand({ Bucket, Key: id, UploadId: f.uploadId,
      MultipartUpload: { Parts: list.map(({ PartNumber, ETag }) => ({ PartNumber, ETag })) } }));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    // A repeated request may find R2 already finished
    const head = await r2.send(new HeadObjectCommand({ Bucket, Key: id })).catch(() => null);
    if (head?.ContentLength !== f.size) throw e;
  }
  await db.update(files).set({ status: "ready", fingerprint: null }).where(eq(files.id, id));
  return { ok: true };
});
