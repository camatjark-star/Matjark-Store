import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { MAX_UPLOAD_IMAGE_BYTES, optimizeUploadedImage, validateUploadedImage } from "../src/lib/media/validate-image";

test("accepts supported image signatures independent of caller MIME metadata", async () => {
  const png = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  ]);
  assert.deepEqual(await validateUploadedImage(png), { mime: "image/png", extension: "png" });
});

test("rejects SVG, HTML, and unknown file signatures", async () => {
  for (const bytes of [
    new TextEncoder().encode("<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>"),
    new TextEncoder().encode("<html>not an image</html>"),
    Uint8Array.from([0x00, 0x01, 0x02, 0x03]),
  ]) assert.equal(await validateUploadedImage(bytes), null);
});

test("rejects empty and oversized image payloads before signature parsing", async () => {
  assert.equal(await validateUploadedImage(new Uint8Array()), null);
  assert.equal(await validateUploadedImage(new Uint8Array(MAX_UPLOAD_IMAGE_BYTES + 1)), null);
});

test("resizes uploaded images to bounded WebP without increasing stored size", async () => {
  const source = await sharp({ create: { width: 1800, height: 1200, channels: 3, background: { r: 180, g: 70, b: 30 } } }).png().toBuffer();
  const result = await optimizeUploadedImage(source);
  const metadata = await sharp(result.bytes).metadata();
  assert.equal(result.mime, "image/webp");
  assert.equal(result.extension, "webp");
  assert.ok(metadata.width! <= 1600 && metadata.height! <= 1600);
  assert.ok(result.storedBytes <= result.originalBytes);
});

test("supports compact thumbnail limits for category uploads", async () => {
  const source = await sharp({ create: { width: 1800, height: 1200, channels: 3, background: { r: 180, g: 70, b: 30 } } }).png().toBuffer();
  const result = await optimizeUploadedImage(source, { maxDimension: 384, quality: 78 });
  const metadata = await sharp(result.bytes).metadata();
  assert.equal(result.mime, "image/webp");
  assert.ok(metadata.width! <= 384 && metadata.height! <= 384);
  assert.ok(result.storedBytes < result.originalBytes);
});

test("preserves payment QR image bytes to avoid lossy compression artifacts", async () => {
  const source = await sharp({ create: { width: 256, height: 256, channels: 3, background: "white" } })
    .png()
    .toBuffer();
  const result = await optimizeUploadedImage(source, { preserveOriginal: true });
  assert.equal(result.mime, "image/png");
  assert.equal(result.extension, "png");
  assert.deepEqual(result.bytes, source);
});

test("rejects images with dimensions beyond the upload policy", async () => {
  const source = await sharp({ create: { width: 8001, height: 1, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(() => optimizeUploadedImage(source), /image_dimensions/);
});
