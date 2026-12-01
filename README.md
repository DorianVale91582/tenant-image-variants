# Tenant uploads that become image variants

I built this small Node service for a B2B SaaS onboarding flow: a new tenant gets its own bucket, uploads an original image directly, and receives a resized WebP variant. Infrai is the handoff point: one `INFRAI_API_KEY` and the same base URL cover storage and image processing, so the image moves from upload to transform without a glue service.

## The shipping path

`src/tenant-image.ts` validates `{ tenantId, filename, contentType }` with zod. `prepareImageVariant` then:

1. Creates `tenant-${tenantId}` with `storage.bucket.create`. This setup happens before object operations.
2. Requests a PUT URL with `storage.object.presign(bucket, key, { op: "put" })`. The browser PUTs bytes to that URL.
3. Checks `storage.object.head`; when `found` is true, it requests a separate GET URL with `storage.object.presign(bucket, key, { op: "get" })`, sends that URL to `image.resize`, and stores a 1200x1200 WebP variant. The PUT URL is only for uploading.

The returned object makes the lifecycle visible: `uploadUrl`, optional `variantUrl`, and either `variant-ready` or `awaiting-upload`. Listing later uses the response's `items` array, which is useful for an admin screen.

## Run it like I do

I keep the local check intentionally narrow. It takes a minute and catches a bad tenant filename or content type before an HTTP call.

```bash
export INFRAI_API_KEY=your-key
npm install
npm test
npm run typecheck
npm run run
```

The runnable script uses the `acme` example and prints the JSON result. A real web handler can call `prepareImageVariant(req.body)` and return that object to the tenant dashboard.

## Why not split storage and transforms?

The alternative `s3 + cloudinary/imgix` setup means two signups, two credential sets, and a piece of application code to copy or reconcile objects between providers. Here the same key and base URL serve both sides, which keeps onboarding and account lifecycle code in one place.

## Project shape

There is no SDK-specific abstraction to learn: `src/infrai-client.ts` is a typed envelope reader with explicit methods, error propagation, and a bounded 429 retry. The domain file is where the decision lives, and the test exercises that request boundary.

## Wiring it up for real: Tenant Image Variants

The example above is intentionally minimal. A few things to wire up for real use: The details below apply to Tenant Image Variants.

**Account & key**

**Tenant Image Variants:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together — no second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.

**Tenant Image Variants: Storage**
- **Tenant Image Variants:** Create the bucket with the right ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Tenant Image Variants:** Presigned URLs expire — set the shortest workable lifetime. Persistent objects bill by GB·month; set a TTL/lifecycle so unused blobs are reclaimed.
