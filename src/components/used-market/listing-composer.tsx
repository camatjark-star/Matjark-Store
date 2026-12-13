"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowDown, ArrowUp, Eye, ImagePlus, LoaderCircle, X } from "lucide-react";
import { t, formatCurrency } from "@/i18n";
import type { UsedListingImage } from "@/lib/used-market";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";

type Category = { id: string; name: Record<string, string> };
type PhotoEntry = { key: string; path?: string; file?: File; preview: string };

export function ListingComposer({ categories, listing, images = [] }: {
  categories: Category[];
  listing?: { id: string; title: string; description: string; category_id: string; price: number | string; contact_phone: string; condition: string; brand: string | null; model: string | null; location: string | null };
  images?: UsedListingImage[];
}) {
  const router = useRouter();
  const [photos, setPhotos] = useState<PhotoEntry[]>(() => images.map((image) => ({ key: image.storage_path, path: image.storage_path, preview: image.signedUrl || "" })));
  const [primaryKey, setPrimaryKey] = useState<string>(() => images.find((image) => image.is_primary)?.storage_path || images[0]?.storage_path || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const totalSize = useMemo(() => photos.reduce((sum, photo) => sum + (photo.file?.size ?? 0), 0), [photos]);
  const photoRef = useRef(photos);

  useEffect(() => { photoRef.current = photos; }, [photos]);
  useEffect(() => () => photoRef.current.forEach((photo) => photo.file && URL.revokeObjectURL(photo.preview)), []);

  function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    const selected = Array.from(files).filter((file) => file.size <= 5 * 1024 * 1024 && ["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type))
      .map((file) => ({ key: crypto.randomUUID(), file, preview: URL.createObjectURL(file) }));
    setPhotos((current) => {
      const next = [...current];
      for (const entry of selected) {
        if (next.length >= 8) break;
        next.push(entry);
      }
      if (!current.length && selected[0]) setPrimaryKey(selected[0].key);
      return next;
    });
  }

  function removePhoto(key: string) {
    const removed = photos.find((photo) => photo.key === key);
    if (removed?.file) URL.revokeObjectURL(removed.preview);
    setPhotos((current) => current.filter((photo) => photo.key !== key));
    if (primaryKey === key) setPrimaryKey(photos.find((photo) => photo.key !== key)?.key || "");
  }

  function movePhoto(key: string, offset: number) {
    setPhotos((current) => {
      const index = current.findIndex((photo) => photo.key === key);
      const target = index + offset;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const result = [...current];
      [result[index], result[target]] = [result[target], result[index]];
      return result;
    });
  }

  function reorder(from: string, target: string) {
    if (!from || from === target) return;
    setPhotos((current) => {
      const sourceIndex = current.findIndex((photo) => photo.key === from);
      const targetIndex = current.findIndex((photo) => photo.key === target);
      if (sourceIndex < 0 || targetIndex < 0) return current;
      const next = [...current];
      const [entry] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, entry);
      return next;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!photos.length || !photos.some((photo) => photo.key === primaryKey) || totalSize > 40 * 1024 * 1024) {
      setMessage(t("usedMarket.failedUpload"));
      return;
    }
    const form = new FormData(event.currentTarget);
    const order: Array<{ kind: "existing"; path: string } | { kind: "new"; index: number }> = [];
    let index = 0;
    for (const photo of photos) {
      if (photo.path) order.push({ kind: "existing", path: photo.path });
      else if (photo.file) {
        form.append("photos", photo.file, photo.file.name);
        order.push({ kind: "new", index: index++ });
      }
    }
    const primary = photos.find((photo) => photo.key === primaryKey);
    let primaryToken = "";
    if (primary?.path) primaryToken = `old:${primary.path}`;
    else if (primary?.file) {
      const fileIndex = photos.slice(0, photos.indexOf(primary)).filter((photo) => photo.file).length;
      primaryToken = `new:${fileIndex}`;
    }
    form.set("photo_order", JSON.stringify(order));
    form.set("primary_photo", primaryToken);
    form.delete("photos");
    for (const photo of photos) if (photo.file) form.append("photos", photo.file, photo.file.name);
    setBusy(true);
    try {
      const response = await fetch(listing ? `/api/used-market/listings/${listing.id}` : "/api/used-market/listings", { method: listing ? "PUT" : "POST", body: form });
      const result = await response.json() as { id?: string; error?: string };
      if (!response.ok || !result.id) {
        if (response.status === 401) router.push(`/login?next=${encodeURIComponent("/used-market/new")}`);
        else setMessage(t(result.error === "contact" ? "usedMarket.contactDetailsBlocked" : result.error === "photos" ? "usedMarket.failedUpload" : "usedMarket.failedSave"));
        return;
      }
      router.push("/used-market/my-listings?saved=1");
      router.refresh();
    } catch {
      setMessage(t("usedMarket.failedSave"));
    } finally {
      setBusy(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, target: string) {
    event.preventDefault();
    if (dragging) reorder(dragging, target);
    setDragging(null);
  }

  return <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]" dir="rtl">
    <div className="grid gap-4 rounded-3xl border border-[var(--line)] bg-white p-4 shadow-sm sm:p-6">
      <p className="text-sm text-[var(--muted)]">{t("usedMarket.requiredFields")}</p>
      <label className="grid gap-1.5 text-sm font-bold">{t("usedMarket.productName")} *<input name="title" defaultValue={listing?.title} required minLength={3} maxLength={160} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]" /></label>
      <label className="grid gap-1.5 text-sm font-bold">{t("usedMarket.productDescription")} *<textarea name="description" defaultValue={listing?.description} required minLength={10} maxLength={5000} rows={5} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal leading-6 outline-none focus:border-[var(--brand-orange)]" /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-bold">{t("usedMarket.price")} *<input name="price" type="number" defaultValue={listing?.price} required min="0.01" max="100000000" step="0.01" inputMode="decimal" className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]" /></label>
        <div className="grid gap-2"><label className="grid gap-1.5 text-sm font-bold">{t("usedMarket.contactPhone")} *<input name="contact_phone" type="tel" defaultValue={listing?.contact_phone} required autoComplete="tel" inputMode="tel" minLength={8} maxLength={40} placeholder="01xxxxxxxxx أو +20xxxxxxxxxx" className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal outline-none focus:border-[var(--brand-orange)]" /><span className="text-xs font-normal leading-5 text-[var(--muted)]">{t("usedMarket.contactPhoneHelp")}</span></label><label className="flex items-start gap-2 rounded-xl bg-[#fff7ec] p-3 text-xs leading-5"><input type="checkbox" name="contact_phone_consent" required defaultChecked={Boolean(listing)} className="mt-1" /><span>{t("usedMarket.contactPhoneConsent")}</span></label></div>
        <label className="grid gap-1.5 text-sm font-bold">{t("usedMarket.category")} *<select name="category_id" defaultValue={listing?.category_id || ""} required className="rounded-xl border border-[var(--line)] bg-white px-3 py-3 font-normal"><option value="" disabled>—</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name.ar || category.name.en}</option>)}</select></label>
        <label className="grid gap-1.5 text-sm font-bold">{t("usedMarket.condition")} *<select name="condition" defaultValue={listing?.condition || ""} required className="rounded-xl border border-[var(--line)] bg-white px-3 py-3 font-normal"><option value="" disabled>—</option><option value="like_new">{t("usedMarket.conditionLikeNew")}</option><option value="very_good">{t("usedMarket.conditionVeryGood")}</option><option value="good">{t("usedMarket.conditionGood")}</option><option value="needs_repair">{t("usedMarket.conditionNeedsRepair")}</option><option value="new">{t("usedMarket.conditionNew")}</option></select></label>
        <label className="grid gap-1.5 text-sm font-bold">{t("usedMarket.brand")}<input name="brand" defaultValue={listing?.brand || ""} maxLength={100} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal" /></label>
        <label className="grid gap-1.5 text-sm font-bold">{t("usedMarket.model")}<input name="model" defaultValue={listing?.model || ""} maxLength={100} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal" /></label>
        <label className="grid gap-1.5 text-sm font-bold">{t("usedMarket.location")}<input name="location" defaultValue={listing?.location || ""} maxLength={120} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal" /></label>
      </div>

      <section className="grid gap-3 border-t border-[var(--line)] pt-5">
        <div><h2 className="font-extrabold">{t("usedMarket.photos")} *</h2><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{t("usedMarket.photosHelp")}</p></div>
        <label className="flex min-h-24 cursor-pointer items-center justify-center gap-3 rounded-2xl border border-dashed border-[#e9c18b] bg-[#fffaf4] px-4 py-5 text-sm font-bold text-[#9e5e11] hover:bg-[#fff5e8]"><ImagePlus size={21} />{t("usedMarket.photos")}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="sr-only" onChange={(event) => { addPhotos(event.currentTarget.files); event.currentTarget.value = ""; }} /></label>
        {photos.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{photos.map((photo, index) => <div key={photo.key} draggable onDragStart={() => setDragging(photo.key)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, photo.key)} className={`relative overflow-hidden rounded-2xl border bg-[var(--surface)] ${dragging === photo.key ? "opacity-50" : ""}`}>
          <div className="relative aspect-square"><Image src={photo.preview} alt={`${t("usedMarket.photos")} ${index + 1}`} fill unoptimized sizes="(max-width:640px) 50vw,160px" className="object-cover" /><WatermarkOverlay seed={photo.key} compact /></div>
          {photo.key === primaryKey ? <span className="absolute right-2 top-2 rounded-lg bg-[#282a2d]/85 px-2 py-1 text-[10px] font-bold text-white">{t("usedMarket.primaryPhoto")}</span> : null}
          <button type="button" onClick={() => removePhoto(photo.key)} aria-label={t("usedMarket.removePhoto")} className="absolute left-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-red-600 shadow"><X size={16} /></button>
          <div className="flex items-center justify-between gap-1 p-2">
            <button type="button" onClick={() => setPrimaryKey(photo.key)} className="text-[10px] font-bold text-[var(--brand-orange)]">{photo.key === primaryKey ? t("usedMarket.primaryPhoto") : t("usedMarket.makePrimary")}</button>
            <div className="flex"><button type="button" onClick={() => movePhoto(photo.key, -1)} disabled={index === 0} aria-label={t("usedMarket.reorderHelp")} className="rounded-lg p-1 disabled:opacity-30"><ArrowUp size={15} /></button><button type="button" onClick={() => movePhoto(photo.key, 1)} disabled={index === photos.length - 1} aria-label={t("usedMarket.reorderHelp")} className="rounded-lg p-1 disabled:opacity-30"><ArrowDown size={15} /></button></div>
          </div>
        </div>)}</div> : null}
      </section>
      {message ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{message}</p> : null}
      <button disabled={busy} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-extrabold text-white shadow-sm disabled:opacity-60">{busy ? <><LoaderCircle size={18} className="animate-spin" />{t("usedMarket.loading")}</> : t(listing ? "usedMarket.saveChanges" : "usedMarket.publishForReview")}</button>
    </div>

    <aside className="h-fit rounded-3xl border border-[#e4edcf] bg-gradient-to-br from-[#f7faef] to-white p-4 lg:sticky lg:top-36">
      <div className="flex items-center gap-2 text-sm font-extrabold text-[#5d7c2a]"><Eye size={17} />{t("usedMarket.preview")}</div>
      <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
        {photos.find((photo) => photo.key === primaryKey)?.preview ? <div className="relative aspect-[4/3]"><Image src={photos.find((photo) => photo.key === primaryKey)?.preview || ""} alt="" fill unoptimized sizes="320px" className="object-cover" /><WatermarkOverlay seed={listing?.id || "listing-preview"} /></div> : <div className="grid aspect-[4/3] place-items-center bg-[var(--surface)] text-xs text-[var(--muted)]">{t("usedMarket.photos")}</div>}
        <div className="p-4"><p className="line-clamp-2 font-extrabold">{listing?.title || t("usedMarket.productName")}</p><p className="mt-2 text-lg font-black text-[var(--brand-orange)]">{formatCurrency(Number(listing?.price || 0), "EGP")}</p><p className="mt-2 text-xs text-[var(--muted)]">{t("usedMarket.contactPhoneVisibility")}</p></div>
      </div>
      <p className="mt-3 text-xs leading-5 text-[var(--muted)]">{t("usedMarket.sellerPrivate")}</p>
    </aside>
  </form>;
}
