"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, LoaderCircle, UploadCloud } from "lucide-react";

type Category = { id: string; name: unknown };
type ImportRow = {
  name: string; price: string; stock_quantity: string; barcode: string; sku: string; description: string;
  category: string; cost: string; brand: string; unit: string; row_number: number; warnings: string[];
  duplicate: boolean; existing: boolean; selected: boolean; category_id: string; imported: boolean;
  discount_price: string; tax_rate: string; preparation_minutes: string; specifications_json: string;
  images_json: string; is_available: string; is_featured: string;
};
type ImportJob = { id: string; source_name: string; imported_count: number; skipped_count: number; updated_count: number; created_at: string };
type Store = { id: string; name: string };
type ProductImportWizardProps = {
  stores: Store[]; categories: Category[]; history?: ImportJob[]; apiBase?: string; templateBase?: string;
  backHref?: string; csvTemplateHref?: string; showHistory?: boolean; allowCsv?: boolean; showExtendedFields?: boolean;
};

const PAGE_SIZE = 50;
const BATCH_SIZE = 250;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const productFields = ["name", "price", "stock_quantity", "barcode", "sku", "cost", "brand", "unit"] as const;
const extendedProductFields = ["discount_price", "tax_rate", "preparation_minutes", "is_available", "is_featured"] as const;
type ProductField = typeof productFields[number] | typeof extendedProductFields[number];

function label(value: unknown) {
  if (value && typeof value === "object") {
    const localized = value as Record<string, unknown>;
    return String(localized.ar ?? localized.en ?? "");
  }
  return String(value ?? "");
}

function validRow(row: ImportRow) {
  const decimal = /^\d{1,10}(\.\d{1,2})?$/;
  const price = Number(row.price);
  const discount = row.discount_price.trim() ? Number(row.discount_price) : null;
  const taxRate = row.tax_rate.trim() ? Number(row.tax_rate) : 0;
  const preparation = row.preparation_minutes.trim() ? Number(row.preparation_minutes) : 0;
  let specificationsValid = true;
  if (row.specifications_json.trim()) {
    try {
      const specifications: unknown = JSON.parse(row.specifications_json);
      specificationsValid = Boolean(specifications && typeof specifications === "object" && !Array.isArray(specifications)
        && Object.keys(specifications).length <= 50
        && Object.entries(specifications).every(([key, value]) => key.trim().length > 0 && key.length <= 80 && (typeof value === "string" || typeof value === "number") && String(value).length <= 2000));
    } catch { specificationsValid = false; }
  }
  let imagesValid = true;
  if (row.images_json.trim()) {
    try {
      const images: unknown = JSON.parse(row.images_json);
      imagesValid = Array.isArray(images) && images.length <= 5 && images.every((image) => typeof image === "string");
    } catch { imagesValid = false; }
  }
  return Boolean(row.name.trim()) && row.name.trim().length <= 160 && decimal.test(row.price) && Number.isFinite(price) && price > 0
    && (!row.discount_price.trim() || (decimal.test(row.discount_price) && discount !== null && discount >= 0 && discount < price))
    && /^\d{1,9}$/.test(row.stock_quantity) && Boolean(row.category_id)
    && (!row.barcode || /^[A-Za-z0-9._-]{3,80}$/.test(row.barcode)) && (!row.sku || /^[A-Za-z0-9._-]{1,80}$/.test(row.sku))
    && (!row.tax_rate.trim() || (/^\d{1,3}(\.\d{1,2})?$/.test(row.tax_rate) && taxRate >= 0 && taxRate <= 100))
    && (!row.preparation_minutes.trim() || (/^\d{1,5}$/.test(row.preparation_minutes) && Number.isInteger(preparation) && preparation <= 10080))
    && (!row.cost.trim() || (decimal.test(row.cost) && Number(row.cost) >= 0))
    && (!row.is_available || ["true", "false"].includes(row.is_available)) && (!row.is_featured || ["true", "false"].includes(row.is_featured))
    && row.description.length <= 4000 && specificationsValid && imagesValid;
}

function importErrorMessage(value: unknown) {
  const code = String(value ?? "");
  const messages: Record<string, string> = {
    choose_store: "اختر المتجر الذي ستضاف إليه المنتجات.", store_unavailable: "المتجر غير متاح للاستيراد أو غير معتمد.", choose_file: "اختر ملفاً لرفعه.",
    unsupported_file: "الصيغ المدعومة هي PDF وExcel (XLSX أو XLSM) وCSV.", file_size: "حجم الملف يجب ألا يتجاوز 10 ميجابايت.", file_signature: "محتوى الملف لا يطابق الصيغة المختارة.",
    csv_format: "ملف CSV غير صالح أو ترميزه ليس UTF‑8.", csv_headers: "ترويسة CSV لا تحتوي على اسم المنتج والسعر والكمية.", csv_store: "معرّف المتجر داخل الملف لا يطابق المتجر المحدد.", csv_rows: "لا توجد صفوف مكتملة في الملف.",
    pdf_unreadable: "تعذر قراءة PDF. تأكد من سلامة الملف ووضوح محتواه.", pdf_ocr_failed: "تعذر تحليل الصور داخل PDF. جرّب ملفاً أوضح أو Excel.", pdf_ocr_page_limit: "الملف الممسوح يتجاوز حد القراءة البالغ 20 صفحة؛ قسّمه إلى ملفات أصغر.", file_unreadable: "تعذر قراءة الملف. تحقق من سلامة الملف وصيغته.", too_many_rows: "تجاوز الملف الحد الأقصى البالغ 10,000 صف.", pdf_no_table: "لم نعثر على بيانات منتجات واضحة داخل PDF. تحقق من وضوح الصورة ووجود الاسم والسعر والكمية.", no_rows: "لم نعثر على صفوف منتجات قابلة للقراءة.",
    duplicate_check_failed: "تعذر فحص المنتجات الموجودة. حاول مجدداً.", category_check_failed: "تعذر فحص التصنيفات.", inactive_category: "اختر تصنيفاً نشطاً لكل منتج.", invalid_product_rows: "راجع الاسم والسعر والكمية والتصنيف والرموز.", duplicate_in_file: "أزل تكرار SKU أو الباركود داخل الملف قبل الاعتماد.", codes_match_different_products: "الباركود وSKU يشيران إلى منتجين مختلفين؛ صحح الأكواد أولاً.", update_failed: "تعذر تحديث منتج موجود. راجع المنتجات المحفوظة قبل إعادة المحاولة.", duplicate_conflict: "تعارضت الأكواد مع منتج آخر أثناء الحفظ.", insert_failed: "تعذر إضافة المنتجات الجديدة.",
  };
  return messages[code] ?? (code || "تعذر إتمام الاستيراد. تحقق من الملف وحاول مجدداً.");
}

export function ProductImportWizard({ stores, categories, history = [], apiBase = "/api/merchant/products/import", templateBase = "/api/merchant/products/import/template", backHref = "/merchant/products", csvTemplateHref, showHistory = true, allowCsv = false, showExtendedFields = false }: ProductImportWizardProps) {
  const [step, setStep] = useState(1);
  const [selectedStore, setSelectedStore] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [mode, setMode] = useState<"skip" | "update">("skip");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const store = stores.find((item) => item.id === selectedStore);
  const visibleProductFields: readonly ProductField[] = showExtendedFields ? [...productFields, ...extendedProductFields] : productFields;

  const stats = useMemo(() => rows.reduce((result, row) => {
    result.total++;
    if (row.imported) return result;
    if (validRow(row)) result.valid++;
    else result.needsReview++;
    if (row.duplicate) result.duplicates++;
    if (row.existing) result.existing++;
    if (row.selected) result.selected++;
    return result;
  }, { total: 0, valid: 0, needsReview: 0, duplicates: 0, existing: 0, selected: 0 }), [rows]);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  async function readFile() {
    if (!file || !selectedStore) return;
    const extension = file.name.toLowerCase().split(".").pop();
    if (!extension || !["pdf", "xlsx", "xlsm"].includes(extension) && !(allowCsv && extension === "csv")) {
      setError(allowCsv ? "اختر ملف PDF أو Excel أو CSV." : "اختر ملف PDF أو Excel بصيغة XLSX أو XLSM.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("الحد الأقصى لحجم الملف 10 ميجابايت.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("vendor_id", selectedStore);
      const response = await fetch(`${apiBase}/preview`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(importErrorMessage(data.error));
      const categoriesByName = new Map<string, Category[]>();
      categories.forEach((category) => {
        const key = label(category.name).trim().toLocaleLowerCase();
        categoriesByName.set(key, [...(categoriesByName.get(key) ?? []), category]);
      });
      setFileName(String(data.fileName || file.name));
      setRows((data.rows as Omit<ImportRow, "selected" | "category_id" | "imported">[]).map((row) => {
        const matches = categoriesByName.get(row.category.trim().toLocaleLowerCase()) ?? [];
        const category = categories.find((item) => item.id === row.category) ?? (matches.length === 1 ? matches[0] : undefined);
        return { ...row, discount_price: row.discount_price || "", tax_rate: row.tax_rate || "", preparation_minutes: row.preparation_minutes || "", specifications_json: row.specifications_json || "", images_json: row.images_json || "", is_available: row.is_available || "", is_featured: row.is_featured || "", selected: true, category_id: category?.id ?? "", imported: false };
      }));
      setPage(0);
      setStep(3);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر قراءة الملف.");
    } finally {
      setBusy(false);
    }
  }

  function update(index: number, key: keyof ImportRow, value: string | boolean) {
    setRows((current) => {
      const next = current.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row);
      if (key !== "barcode" && key !== "sku") return next;
      const firstRowForCode = new Map<string, number>();
      const duplicates = new Set<number>();
      next.forEach((row, rowIndex) => {
        [row.barcode && `barcode:${row.barcode}`, row.sku && `sku:${row.sku}`].filter(Boolean).forEach((code) => {
          const first = firstRowForCode.get(code!);
          if (first !== undefined) { duplicates.add(first); duplicates.add(rowIndex); }
          else firstRowForCode.set(code!, rowIndex);
        });
      });
      return next.map((row, rowIndex) => ({ ...row, duplicate: duplicates.has(rowIndex), existing: rowIndex === index ? false : row.existing }));
    });
  }

  async function commit() {
    const selected = rows.map((row, index) => ({ row, index })).filter(({ row }) => row.selected && !row.imported);
    if (!selected.length) return;
    if (selected.some(({ row }) => !validRow(row))) {
      setError("أكمل اسم المنتج والسعر والكمية والتصنيف لكل صف محدد قبل الحفظ.");
      return;
    }
    if (selected.some(({ row }) => row.duplicate)) {
      setError("ألغِ تحديد الصفوف المكررة داخل الملف قبل الحفظ.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    const batchCount = Math.ceil(selected.length / BATCH_SIZE);
    let imported = 0;
    let skipped = 0;
    let updated = 0;
    for (let offset = 0; offset < selected.length; offset += BATCH_SIZE) {
      const batch = selected.slice(offset, offset + BATCH_SIZE);
      const batchNumber = Math.floor(offset / BATCH_SIZE) + 1;
      try {
        const response = await fetch(`${apiBase}/commit`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ vendorId: selectedStore, fileName, batchNumber, batchCount, mode, rows: batch.map(({ row }) => row) }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(importErrorMessage(result.error));
        imported += Number(result.imported_count) || 0;
        skipped += Number(result.skipped_count) || 0;
        updated += Number(result.updated_count) || 0;
        const completed = new Set(batch.map(({ index }) => index));
        setRows((current) => current.map((row, index) => completed.has(index) ? { ...row, selected: false, imported: true } : row));
        setMessage(`تمت الدفعة ${batchNumber} من ${batchCount}: ${imported} جديد، ${updated} محدّث، ${skipped} متخطى.`);
      } catch (cause) {
        const detail = cause instanceof Error ? cause.message : "تعذر حفظ المنتجات.";
        setError(`توقف الحفظ بعد ${imported + skipped + updated} منتج. راجع سجل الاستيراد قبل إعادة المحاولة: ${detail}`);
        setBusy(false);
        return;
      }
    }
    setMessage(`اكتمل الاستيراد: ${imported} جديد، ${updated} محدّث، ${skipped} متخطى.`);
    setRows([]);
    setFile(null);
    setPage(0);
    setStep(2);
    setBusy(false);
  }

  const stepLabel = (value: number, title: string) => <div className={`flex items-center gap-2 text-xs font-bold ${step === value ? "text-[var(--ink)]" : value < step ? "text-[#5d7c2a]" : "text-[var(--muted)]"}`}><span className={`grid h-8 w-8 place-items-center rounded-full ${value < step ? "bg-[#edf5db]" : step === value ? "bg-[var(--brand-orange)] text-white" : "bg-[var(--surface)]"}`}>{value < step ? <Check size={15} /> : value}</span>{title}</div>;

  return <section dir="rtl" className="mx-auto max-w-6xl">
    <div className="rounded-3xl bg-gradient-to-l from-[#fff3e4] via-white to-[#f0f6e3] p-6 sm:p-9">
      <Link href={backHref} className="inline-flex items-center gap-2 text-xs font-bold text-[var(--muted)]"><ArrowRight size={15} />العودة إلى المنتجات</Link>
      <div className="mt-5 flex items-start gap-4"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-[var(--brand-orange)] shadow-sm"><FileSpreadsheet size={23} /></div><div><p className="text-xs font-bold text-[#688d2e]">استيراد منظم وآمن</p><h1 className="mt-1 text-2xl font-black sm:text-3xl">استيراد المنتجات</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">اختر المتجر وارفع Excel أو PDF نصياً أو ممسوحاً ضوئياً؛ تُقرأ الصور عبر OCR حتى 20 صفحة. راجع البيانات والتصنيفات وعدّلها قبل اعتماد المنتجات.</p></div></div>
      <div className="mt-7 grid gap-3 border-t border-[var(--line)] pt-5 sm:grid-cols-3">{stepLabel(1, "اختيار المتجر")}{stepLabel(2, "رفع الملف")}{stepLabel(3, "مراجعة واعتماد")}</div>
    </div>

    {error ? <p role="alert" className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p> : null}
    {message ? <p role="status" className="mt-4 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">{message}</p> : null}
    {!stores.length ? <p role="status" className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">لا توجد متاجر معتمدة متاحة لاستيراد المنتجات إليها.</p> : null}

    {step === 1 ? <div className="mt-5 rounded-3xl border border-[var(--line)] bg-white p-5 shadow-sm sm:p-7">
      <span className="text-xs font-bold text-[var(--muted)]">الخطوة 1 من 3</span><h2 className="mt-2 text-xl font-black">حدد المتجر الذي ستضاف إليه المنتجات</h2>
      <label className="mt-5 grid max-w-xl gap-2 text-sm font-bold">المتجر
        <select value={selectedStore} onChange={(event) => setSelectedStore(event.target.value)} className="min-h-12 rounded-xl border border-[var(--line)] bg-white px-3" required disabled={!stores.length}>
          <option value="">اختر متجراً</option>{stores.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <p className="mt-3 text-xs leading-5 text-[var(--muted)]">تُحفظ المنتجات في المتجر المحدد فقط. راجع اسم المتجر قبل متابعة رفع الملف.</p>
      <button type="button" disabled={!selectedStore} onClick={() => { setError(""); setStep(2); }} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-orange)] px-5 text-sm font-bold text-white disabled:opacity-50">متابعة لرفع الملف<ChevronLeft size={17} /></button>
    </div> : null}

    {step === 2 ? <div className="mt-5 rounded-3xl border border-[var(--line)] bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><span className="text-xs font-bold text-[var(--muted)]">الخطوة 2 من 3</span><h2 className="mt-2 text-xl font-black">ارفع ملف المنتجات</h2><p className="mt-1 text-sm text-[var(--muted)]">المتجر المحدد: <strong className="text-[var(--ink)]">{store?.name}</strong></p></div><div className="flex flex-wrap gap-2"><Link href={`${templateBase}?format=xlsx`} prefetch={false} download className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] px-3 text-xs font-bold"><Download size={15} />قالب Excel</Link><Link href={`${templateBase}?format=pdf`} prefetch={false} download className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] px-3 text-xs font-bold"><Download size={15} />نموذج PDF</Link>{csvTemplateHref ? <Link href={csvTemplateHref} prefetch={false} download className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] px-3 text-xs font-bold"><Download size={15} />قالب CSV</Link> : null}</div></div>
      <label className="mt-5 flex min-h-44 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#d9e2c5] bg-[#fbfcf8] p-5 text-center hover:border-[var(--brand-orange)]">
        <UploadCloud size={28} className="text-[var(--brand-orange)]" /><span className="mt-3 text-sm font-extrabold">اسحب الملف إلى هنا أو اضغط لاختياره</span><span className="mt-1 text-xs text-[var(--muted)]">Excel XLSX أو XLSM، PDF نصي{allowCsv ? "، أو CSV" : ""} · حتى 10 ميجابايت</span>
        <input type="file" accept={`.xlsx,.xlsm,.pdf${allowCsv ? ",.csv,text/csv" : ""},application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel.sheet.macroEnabled.12,application/pdf`} onChange={(event) => { setFile(event.target.files?.[0] ?? null); setError(""); }} className="mt-4 max-w-full text-xs" disabled={busy} />
      </label>
      {file ? <p className="mt-3 flex items-center gap-2 rounded-xl bg-[var(--surface)] p-3 text-xs"><FileText size={16} className="text-[#688d2e]" /><span className="min-w-0 flex-1 truncate font-bold">{file.name}</span><span className="shrink-0 text-[var(--muted)]">{(file.size / 1024 / 1024).toFixed(2)} MB</span></p> : null}
      <div className="mt-5 flex flex-wrap justify-between gap-2"><button type="button" onClick={() => setStep(1)} className="min-h-11 rounded-xl border border-[var(--line)] px-4 text-sm font-bold">رجوع</button><button type="button" disabled={!file || busy} onClick={() => void readFile()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-orange)] px-5 text-sm font-bold text-white disabled:opacity-50">{busy ? <><LoaderCircle size={16} className="animate-spin" />جارٍ قراءة الملف</> : <>قراءة الملف<ChevronLeft size={17} /></>}</button></div>
    </div> : null}

    {step === 3 ? <div className="mt-5 rounded-3xl border border-[var(--line)] bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><span className="text-xs font-bold text-[var(--muted)]">الخطوة 3 من 3</span><h2 className="mt-2 text-xl font-black">راجع البيانات قبل الاعتماد</h2><p className="mt-1 text-sm text-[var(--muted)]">{fileName} · {stats.total.toLocaleString("ar-EG")} صف · {store?.name}</p></div><button type="button" disabled={busy} onClick={() => { setStep(2); setError(""); }} className="min-h-10 rounded-xl border border-[var(--line)] px-3 text-xs font-bold">اختيار ملف آخر</button></div>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5"><Metric label="صفوف صالحة" value={stats.valid} /><Metric label="تحتاج مراجعة" value={stats.needsReview} /><Metric label="مكررة بالملف" value={stats.duplicates} /><Metric label="موجودة مسبقاً" value={stats.existing} /><Metric label="محددة للحفظ" value={stats.selected} /></div>
      <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl bg-[var(--surface)] p-3 text-xs"><span className="font-extrabold">المنتجات الموجودة:</span><label className="flex items-center gap-1.5"><input type="radio" checked={mode === "skip"} onChange={() => setMode("skip")} />تخطيها</label><label className="flex items-center gap-1.5"><input type="radio" checked={mode === "update"} onChange={() => setMode("update")} />تحديثها بعد موافقتي</label><button type="button" onClick={() => setRows((current) => current.map((row) => row.imported ? row : { ...row, selected: validRow(row) && !row.duplicate }))} className="font-bold underline">تحديد الصالح</button><button type="button" onClick={() => setRows((current) => current.map((row) => ({ ...row, selected: false })))} className="font-bold underline">إلغاء التحديد</button></div>
       {rows.length ? <div className="mt-4 overflow-x-auto rounded-2xl border border-[var(--line)]"><table className="min-w-[1050px] w-full text-right text-xs"><thead className="bg-[var(--surface)]"><tr><th className="p-3">حفظ</th>{visibleProductFields.map((field) => <th key={field} className="p-3">{fieldLabel(field)}</th>)}<th className="p-3">تصنيف المنصة</th><th className="p-3">الوصف</th><th className="p-3">الحالة</th></tr></thead><tbody>{pageRows.map((row, pageIndex) => {
        const index = page * PAGE_SIZE + pageIndex;
        const status = row.imported ? { text: "تم الحفظ", className: "text-green-700" } : row.duplicate ? { text: "تكرار داخل الملف", className: "text-amber-700" } : row.existing ? { text: "موجود مسبقاً", className: "text-amber-700" } : validRow(row) ? { text: "جاهز", className: "text-green-700" } : { text: "راجع الحقول", className: "text-red-700" };
         return <tr key={`${row.row_number}-${index}`} className="border-t border-[var(--line)]"><td className="p-3"><input type="checkbox" checked={row.selected} disabled={row.imported} onChange={(event) => update(index, "selected", event.target.checked)} /></td>{visibleProductFields.map((field) => <td className="p-2" key={field}>{field === "is_available" || field === "is_featured" ? <select aria-label={`${fieldLabel(field)} ${row.row_number}`} value={row[field]} disabled={row.imported} onChange={(event) => update(index, field, event.target.value)} className="w-24 rounded-lg border border-[var(--line)] bg-white p-2"><option value="">افتراضي</option><option value="true">نعم</option><option value="false">لا</option></select> : <input aria-label={`${fieldLabel(field)} ${row.row_number}`} value={row[field]} disabled={row.imported} onChange={(event) => update(index, field, event.target.value)} className="w-28 rounded-lg border border-[var(--line)] p-2" />}</td>)}<td className="p-2"><select aria-label={`تصنيف الصف ${row.row_number}`} value={row.category_id} disabled={row.imported} onChange={(event) => update(index, "category_id", event.target.value)} className="w-44 rounded-lg border border-[var(--line)] bg-white p-2"><option value="">اختر تصنيفاً</option>{categories.map((category) => <option key={category.id} value={category.id}>{label(category.name)}</option>)}</select></td><td className="p-2"><input aria-label={`الوصف ${row.row_number}`} value={row.description} disabled={row.imported} onChange={(event) => update(index, "description", event.target.value)} className="w-48 rounded-lg border border-[var(--line)] p-2" /></td><td className={`p-3 font-bold ${status.className}`}>{status.text}</td></tr>;
      })}</tbody></table></div> : <p className="mt-4 rounded-2xl border border-dashed border-[var(--line)] p-7 text-center text-sm text-[var(--muted)]">لم يتم العثور على صفوف للعرض. يمكنك اختيار ملف آخر.</p>}
      {rows.length ? <div className="mt-3 flex items-center justify-between text-sm"><button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[var(--line)] px-3 disabled:opacity-50"><ChevronRight size={15} />السابق</button><span>{(page + 1).toLocaleString("ar-EG")} / {pageCount.toLocaleString("ar-EG")}</span><button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[var(--line)] px-3 disabled:opacity-50">التالي<ChevronLeft size={15} /></button></div> : null}
      <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-[var(--line)] pt-4"><button type="button" disabled={busy} onClick={() => setStep(2)} className="min-h-11 rounded-xl border border-[var(--line)] px-4 text-sm font-bold">رجوع للملف</button><button type="button" disabled={busy || !stats.selected} onClick={() => void commit()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--brand-orange)] px-5 text-sm font-bold text-white disabled:opacity-50">{busy ? <><LoaderCircle size={16} className="animate-spin" />جارٍ حفظ الدفعة</> : `اعتماد ${stats.selected.toLocaleString("ar-EG")} منتج`}</button></div>
      <p className="mt-3 text-xs leading-5 text-[var(--muted)]">تأكد من الاسم والسعر والكمية وتصنيف المنصة قبل الاعتماد. لن تُنشر المنتجات تلقائياً؛ ستظهر ضمن منتجات المتجر وفق حالة الإتاحة.</p>
    </div> : null}

    {showHistory ? <div className="mt-7 rounded-3xl border border-[var(--line)] bg-white p-5 sm:p-7"><h2 className="text-lg font-black">سجل الاستيراد</h2>{history.length ? <div className="mt-3 divide-y divide-[var(--line)]">{history.map((job) => <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"><span className="font-bold">{job.source_name}</span><span className="text-[var(--muted)]">{new Date(job.created_at).toLocaleString("ar-EG")}</span><span className="text-green-700">أضيف {job.imported_count}</span><span className="text-amber-700">تُخطي {job.skipped_count}</span><span className="text-blue-700">حُدّث {job.updated_count}</span></div>)}</div> : <p className="mt-2 text-sm text-[var(--muted)]">لا توجد عمليات استيراد سابقة لهذا المتجر.</p>}</div> : null}
  </section>;
}

function fieldLabel(field: ProductField) {
  const labels: Record<ProductField, string> = { name: "اسم المنتج", price: "السعر", discount_price: "سعر الخصم", stock_quantity: "الكمية", barcode: "الباركود", sku: "رمز المنتج", tax_rate: "الضريبة %", preparation_minutes: "التحضير بالدقائق", cost: "التكلفة", brand: "العلامة", unit: "الوحدة", is_available: "متاح", is_featured: "مميز" };
  return labels[field];
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl bg-[var(--surface)] p-3"><p className="text-[10px] font-bold text-[var(--muted)]">{label}</p><p className="mt-1 text-lg font-black">{value.toLocaleString("ar-EG")}</p></div>;
}
