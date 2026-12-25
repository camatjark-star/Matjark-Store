import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";

export const MAX_UPLOAD_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const OPTIMIZABLE_IMAGE_MIMES = new Set([...ALLOWED_IMAGE_MIMES, "image/avif"]);

export async function validateUploadedImage(bytes: Uint8Array) {
  if (!bytes.byteLength || bytes.byteLength > MAX_UPLOAD_IMAGE_BYTES) return null;
  const detected = await fileTypeFromBuffer(bytes);
  if (!detected || !ALLOWED_IMAGE_MIMES.has(detected.mime)) return null;
  return { mime: detected.mime, extension: detected.ext };
}

export async function optimizeUploadedImage(bytes: Buffer, { preserveOriginal = false, maxDimension = 1600, quality = 82 }: { preserveOriginal?: boolean; maxDimension?: number; quality?: number } = {}) {
  if (!bytes.byteLength || bytes.byteLength > MAX_UPLOAD_IMAGE_BYTES) throw new Error("file_size");
  const sourceType = await fileTypeFromBuffer(bytes);
  if (!sourceType || !OPTIMIZABLE_IMAGE_MIMES.has(sourceType.mime)) throw new Error("unsupported_image");
  const metadata = await sharp(bytes, { limitInputPixels: 64_000_000 }).metadata();
  if (!metadata.width || !metadata.height || metadata.width > 8000 || metadata.height > 8000 || metadata.width * metadata.height > 64_000_000) {
    throw new Error("image_dimensions");
  }
  if (preserveOriginal) {
    return { bytes, mime: sourceType.mime, extension: sourceType.ext, originalBytes: bytes.byteLength, storedBytes: bytes.byteLength };
  }
  const webp = await sharp(bytes, { limitInputPixels: 64_000_000 })
    .rotate()
    .resize({ width: maxDimension, height: maxDimension, fit: "inside", withoutEnlargement: true })
    .webp({ quality, effort: 4 })
    .toBuffer();
  if (webp.byteLength >= bytes.byteLength) {
    return { bytes, mime: sourceType.mime, extension: sourceType.ext, originalBytes: bytes.byteLength, storedBytes: bytes.byteLength };
  }
  return { bytes: webp, mime: "image/webp" as const, extension: "webp" as const, originalBytes: bytes.byteLength, storedBytes: webp.byteLength };
}
