import assert from "node:assert/strict";
import test from "node:test";
import { resolvePublicProductImageSource } from "../src/lib/product-image-source";

const supabaseUrl = "https://msslufrbxcvnwmdrseyb.supabase.co";

test("allows public product-media objects from the configured Supabase project", () => {
  assert.equal(
    resolvePublicProductImageSource(`${supabaseUrl}/storage/v1/object/public/product-media/item/photo.webp?cache=1`, supabaseUrl),
    `${supabaseUrl}/storage/v1/object/public/product-media/item/photo.webp`,
  );
});

test("allows Safka supplier media through the watermarked image route", () => {
  const image = "https://safka.fra1.cdn.digitaloceanspaces.com/media/item/photo.webp?width=800#preview";
  assert.equal(
    resolvePublicProductImageSource(image, supabaseUrl),
    "https://safka.fra1.cdn.digitaloceanspaces.com/media/item/photo.webp?width=800",
  );
});

test("rejects external hosts, non-media paths, credentials, and tokenized Supabase objects", () => {
  for (const image of [
    "https://attacker.example/media/photo.webp",
    "https://safka.fra1.cdn.digitaloceanspaces.com/private/photo.webp",
    "https://user@safka.fra1.cdn.digitaloceanspaces.com/media/photo.webp",
    `${supabaseUrl}/storage/v1/object/public/product-media/item/photo.webp?token=secret`,
    "http://safka.fra1.cdn.digitaloceanspaces.com/media/photo.webp",
  ]) assert.equal(resolvePublicProductImageSource(image, supabaseUrl), null);
});
