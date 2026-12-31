import { ListPartsCommand } from "@aws-sdk/client-s3";
import { r2, Bucket } from "./server";

export async function listParts(Key: string, UploadId: string) {
  const all: { PartNumber: number; ETag: string; Size: number }[] = [];
  let marker: string | undefined;
  do {
    const res = await r2.send(new ListPartsCommand({ Bucket, Key, UploadId, PartNumberMarker: marker }));
    for (const p of res.Parts ?? []) all.push({ PartNumber: p.PartNumber!, ETag: p.ETag!, Size: p.Size! });
    marker = res.IsTruncated ? res.NextPartNumberMarker : undefined;
  } while (marker);
  return all;
}
