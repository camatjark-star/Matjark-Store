import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const CIPHER = "aes-256-gcm";

function encryptionKey() {
  const configured = process.env.DROPSHIPPING_ENCRYPTION_KEY?.trim();
  if (!configured) throw new Error("DROPSHIPPING_ENCRYPTION_KEY_MISSING");
  const key = /^[0-9a-f]{64}$/i.test(configured)
    ? Buffer.from(configured, "hex")
    : Buffer.from(configured, "base64");
  if (key.byteLength !== 32) throw new Error("DROPSHIPPING_ENCRYPTION_KEY_INVALID");
  return key;
}

export function encryptProviderSecret(value: string) {
  if (!value) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv(CIPHER, encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from([1]), iv, tag, encrypted]);
}

export function decryptProviderSecret(value: Uint8Array | Buffer | null) {
  if (!value) return null;
  const bytes = Buffer.from(value);
  if (bytes.length < 30 || bytes[0] !== 1) throw new Error("DROPSHIPPING_SECRET_FORMAT_INVALID");
  const iv = bytes.subarray(1, 13);
  const tag = bytes.subarray(13, 29);
  const encrypted = bytes.subarray(29);
  const decipher = createDecipheriv(CIPHER, encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}
