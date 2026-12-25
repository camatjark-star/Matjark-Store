export async function uploadImageFile(file: File, purpose: "merchant-product" | "admin-product" | "admin-store" | "admin-category", storeId?: string) {
  const startedAt = performance.now();
  const form = new FormData();
  form.set("file", file);
  form.set("purpose", purpose);
  if (storeId) form.set("store_id", storeId);
  try {
    const response = await fetch("/api/media/upload", { method: "POST", body: form });
    const result = await response.json() as { path?: string; url?: string; error?: string };
    if (!response.ok || !result.path || !result.url) throw new Error(result.error || "upload_failed");
    if (process.env.NEXT_PUBLIC_MATJARK_PERF_DIAGNOSTICS === "1") {
      console.info(JSON.stringify({
        event: "matjark_media_upload",
        purpose,
        fileBytes: file.size,
        durationMs: Number((performance.now() - startedAt).toFixed(1)),
        status: response.status,
        outcome: "uploaded",
      }));
    }
    return { path: result.path, url: result.url };
  } catch (error) {
    if (process.env.NEXT_PUBLIC_MATJARK_PERF_DIAGNOSTICS === "1") {
      console.error(JSON.stringify({
        event: "matjark_media_upload",
        purpose,
        fileBytes: file.size,
        durationMs: Number((performance.now() - startedAt).toFixed(1)),
        outcome: "failed",
        errorName: error instanceof Error ? error.name : "unknown",
      }));
    }
    throw error;
  }
}
