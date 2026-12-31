import { AbortMultipartUploadCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { files } from "@/db/schema";
import { db, r2, Bucket, route, ownFile } from "@/lib/server";

export const DELETE = route(async (_req, userId, id) => {
  const f = await ownFile(id, userId);
  if (f.status === "uploading") {
    await r2.send(new AbortMultipartUploadCommand({ Bucket, Key: id, UploadId: f.uploadId }))
      .catch((e) => { if (e.name !== "NoSuchUpload") throw e; });
  }
  await r2.send(new DeleteObjectCommand({ Bucket, Key: id }));
  await db.delete(files).where(eq(files.id, id));
  return { ok: true };
});