import { z } from "zod";
import { infrai } from "./infrai-client.js";

export const uploadRequest = z.object({ tenantId: z.string().min(1), filename: z.string().regex(/^[a-zA-Z0-9._-]+$/), contentType: z.string().startsWith("image/") });
export type UploadRequest = z.infer<typeof uploadRequest>;

export async function prepareImageVariant(input: unknown) {
  const request = uploadRequest.parse(input);
  const bucket = `tenant-${request.tenantId}`;
  await infrai.storage.bucket.create({ name: bucket });
  const key = `originals/${request.filename}`;
  const upload = await infrai.storage.object.presign(bucket, key, { op: "put", expires_seconds: 600, content_type: request.contentType, idempotency_key: `${request.tenantId}:${request.filename}` });
  const source = await infrai.storage.object.head(bucket, key);
  const download = source.found ? await infrai.storage.object.presign(bucket, key, { op: "get", expires_seconds: 600 }) : undefined;
  const variant = download ? await infrai.image.resize({ image: download.url, width: 1200, height: 1200, fit: "inside", enlarge: false, format: "webp", store: true }) : undefined;
  return { tenantId: request.tenantId, uploadUrl: upload.url, variantUrl: variant?.url, status: source.found ? "variant-ready" : "awaiting-upload" };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const input = { tenantId: "acme", filename: "logo.png", contentType: "image/png" };
  prepareImageVariant(input).then(result => console.log(JSON.stringify(result, null, 2))).catch(error => { console.error(error.message); process.exitCode = 1; });
}
