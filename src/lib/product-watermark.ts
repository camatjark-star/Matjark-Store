import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { fileTypeFromBuffer } from "file-type";

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

function errorResponse(status: number, message: string) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function watermarkImageResponse(input: Buffer, downloadName: string, download: boolean, placementSeed: string) {
  if (input.byteLength > MAX_IMAGE_BYTES) return errorResponse(413, "Image is too large");
  const detected = await fileTypeFromBuffer(input);
  if (!detected || !ALLOWED_IMAGE_TYPES.has(detected.mime)) return errorResponse(415, "Unsupported image format");

  try {
    const image = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" }).rotate();
    const normalized = await image.toBuffer();
    const metadata = await sharp(normalized, { limitInputPixels: 40_000_000 }).metadata();
    if (!metadata.width || !metadata.height) return errorResponse(415, "Invalid image");

    const logoWidth = Math.max(1, Math.min(160, Math.round(metadata.width * 0.14)));
    const logoHeight = Math.max(1, Math.round(logoWidth * 113 / 284));
    const margin = Math.max(10, Math.round(metadata.width * 0.025));
    const logo = await sharp(await readFile(join(process.cwd(), "public", "brand", "matjark-watermark.png")))
      .resize({ width: logoWidth, height: logoHeight, fit: "inside", withoutEnlargement: true })
      .ensureAlpha()
      .linear([1, 1, 1, 0.72], [0, 0, 0, 0])
      .png()
      .toBuffer();
    let hash = 0;
    for (let index = 0; index < placementSeed.length; index += 1) hash = (hash * 31 + placementSeed.charCodeAt(index)) >>> 0;
    const positions = [
      [margin, margin],
      [Math.max(0, metadata.width - logoWidth - margin), margin],
      [margin, Math.max(0, metadata.height - logoHeight - margin)],
      [Math.max(0, metadata.width - logoWidth - margin), Math.max(0, metadata.height - logoHeight - margin)],
      [Math.max(0, Math.round((metadata.width - logoWidth) / 2)), Math.max(0, Math.round((metadata.height - logoHeight) / 2))],
    ];
    const patterns = [[0, 2, 3], [1, 3, 4], [2, 0, 1], [3, 1, 4], [4, 0, 2]];
    const selectedPositions = patterns[hash % patterns.length].map((index) => positions[index]);
    const outputFormat = (detected.ext === "jpg" ? "jpeg" : detected.ext) as "jpeg" | "png" | "webp" | "avif";
    const formatOptions = outputFormat === "png" ? { compressionLevel: 8 } : outputFormat === "jpeg" ? { quality: 88, mozjpeg: true } : { quality: 88 };
    const stamped = await sharp(normalized, { limitInputPixels: 40_000_000 })
      .composite(selectedPositions.map(([left, top]) => ({ input: logo, left, top })))
      .toFormat(outputFormat, formatOptions)
      .toBuffer();

    const ext = detected.ext === "jpg" ? "jpg" : detected.ext;
    const headers = new Headers({
      "Content-Type": detected.mime,
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Length": String(stamped.byteLength),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${downloadName}.${ext}"; filename*=UTF-8''${encodeURIComponent(`${downloadName}.${ext}`)}`,
    });
    return new Response(new Uint8Array(stamped), { headers });
  } catch (error) {
    console.error("Could not watermark product photo", error);
    return errorResponse(415, "Invalid image");
  }
}

export function imageTooLargeResponse() {
  return errorResponse(413, "Image is too large");
}
