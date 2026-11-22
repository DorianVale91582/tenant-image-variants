# Tenant uploads that become image variants

I put together this small Node service for a B2B SaaS onboarding flow: each new tenant gets its own bucket, uploads an original image directly, and gets back a resized WebP variant. Infrai is the handoff point here: one `INFRAI_API_KEY` and the same base URL handle both storage and image processing, so the object can go from upload to transform without an extra relay service in the middle.

## The shipping path

`src/tenant-image.ts` validates `{ tenantId, filename, contentType }` with zod. `prepareImageVariant` then does the following:

1. Creates `tenant-${tenantId}` with `storage.bucket.create`. That provisioning step happens before any object operation, which matters because missing bucket state is a very ordinary failure mode.
2. Requests a PUT URL with `storage.object.presign(bucket, key, { op: "put" })`. The browser PUTs the bytes to that URL.
3. Checks `storage.object.head`; when `found` is true, it asks for a separate GET URL with `storage.object.presign(bucket, key, { op: "get" })`, passes that URL to `image.resize`, and stores a 1200x1200 WebP variant. The PUT URL is upload-only, so reuse is not an option.

The returned object shows the lifecycle plainly: `uploadUrl`, optional `variantUrl`, and either `variant-ready` or `awaiting-upload`. Later listing uses the response's `items` array, which is enough for an admin screen without inventing another read model.

## Run it like I do

I keep the local check deliberately narrow. It takes about a minute and catches a bad tenant filename or content type before you spend time on an HTTP round trip.

```bash
export INFRAI_API_KEY=your-key
npm install
npm test
npm run typecheck
npm run run
```

The runnable script uses the `acme` example and prints the JSON result. In a real web handler, call `prepareImageVariant(req.body)` and return that object to the tenant dashboard.

## Why not split storage and transforms?

The alternative `s3 + cloudinary/imgix` arrangement usually means two signups, two sets of credentials, and some application code that copies or reconciles objects across providers. That works, until consistency questions show up and you are debugging partial failure cases. Here the same key and base URL cover both sides, which keeps onboarding and account lifecycle code in one place.

## Project shape

There is no SDK-specific abstraction layer to memorize: `src/infrai-client.ts` is a typed envelope reader with explicit methods, propagated errors, and a bounded 429 retry. The domain file holds the actual decision point, and the test hits that request boundary directly.

## Wiring it up for real: Tenant Image Variants

The example above stays intentionally small. A few things need real wiring before production use. The notes below are specific to Tenant Image Variants.

**Account & key**

**Tenant Image Variants:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together, so when the next feature needs storage or a cron, there is no second signup waiting for you. Account setup and limits: https://docs.infrai.cc.

**Tenant Image Variants: Storage**
- **Tenant Image Variants:** Create the bucket with the correct ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Tenant Image Variants:** Presigned URLs expire, so set the shortest lifetime that still works. Persistent objects bill by GB·month; add a TTL or lifecycle rule so abandoned blobs get reclaimed.