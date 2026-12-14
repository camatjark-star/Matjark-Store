export async function uploadImageFile(file: File, purpose: "merchant-product" | "admin-product" | "admin-store", storeId?: string) {
  const form = new FormData();
  form.set("file", file);
  form.set("purpose", purpose);
  if (storeId) form.set("store_id", storeId);
  const response = await fetch("/api/media/upload", { method: "POST", body: form });
  const result = await response.json() as { path?: string; url?: string; error?: string };
  if (!response.ok || !result.path || !result.url) throw new Error(result.error || "upload_failed");
  return { path: result.path, url: result.url };
}
