import assert from "node:assert/strict";
import { prepareImageVariant, uploadRequest } from "./tenant-image.js";
import { infrai } from "./infrai-client.js";

const accepted = uploadRequest.safeParse({ tenantId: "acme", filename: "logo.png", contentType: "image/png" });
assert.equal(accepted.success, true);
const rejected = uploadRequest.safeParse({ tenantId: "acme", filename: "logo.exe", contentType: "application/octet-stream" });
assert.equal(rejected.success, false);
console.log("request boundary test passed");

const original = { create: infrai.storage.bucket.create, presign: infrai.storage.object.presign, head: infrai.storage.object.head, resize: infrai.image.resize };
try {
  let found = true;
  const operations: string[] = [];
  infrai.storage.bucket.create = async () => ({});
  infrai.storage.object.head = async () => ({ found });
  infrai.storage.object.presign = async (_bucket, _key, body) => {
    operations.push(body.op);
    return { url: `https://example.test/${body.op}` };
  };
  infrai.image.resize = async body => {
    assert.equal(body.image, "https://example.test/get");
    return { url: "https://example.test/variant" };
  };
  const input = { tenantId: "acme", filename: "logo.png", contentType: "image/png" };
  const ready = await prepareImageVariant(input);
  assert.deepEqual(operations, ["put", "get"]);
  assert.equal(ready.uploadUrl, "https://example.test/put");
  assert.equal(ready.status, "variant-ready");
  found = false;
  operations.length = 0;
  const pending = await prepareImageVariant(input);
  assert.deepEqual(operations, ["put"]);
  assert.equal(pending.status, "awaiting-upload");
  assert.equal(pending.variantUrl, undefined);
  console.log("resize retrieval URL regression test passed");
} finally {
  infrai.storage.bucket.create = original.create;
  infrai.storage.object.presign = original.presign;
  infrai.storage.object.head = original.head;
  infrai.image.resize = original.resize;
}
