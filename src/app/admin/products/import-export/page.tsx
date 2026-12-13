import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Download, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { AdminProductExportControls } from "@/components/admin/product-export-controls";
import { ProductImportWizard } from "@/components/merchant/product-import-wizard";
import { requireAdminPermission } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "استيراد وتصدير المنتجات", robots: { index: false, follow: false } };

const importErrors: Record<string, string> = {
  preview_required: "ابدأ الاستيراد من هذه الصفحة لمعاينة المنتجات ومراجعتها قبل الحفظ.",
  csv_file: "اختر ملف CSV صالحاً بحجم لا يتجاوز 20 ميجابايت.",
  csv_format: "تنسيق الملف غير صالح أو علامات الاقتباس غير مكتملة.",
  csv_headers: "ترويسة CSV غير مطابقة للقالب.",
  csv_rows: "يجب أن يحتوي الملف على صف منتج واحد على الأقل، وأن تتطابق أعمدة كل الصفوف.",
  csv_values: "توجد قيم منتج غير صالحة؛ لم يتم استيراد أي صف.",
  csv_check: "تعذر التحقق من المتاجر والأقسام.",
  csv_relationship: "تأكد أن كل متجر وقسم معتمدان ومربوطان ببعضهما.",
  csv_duplicate: "يوجد تكرار في قيمة فريدة مثل الرابط أو الباركود.",
  csv_save: "تعذر استيراد المنتجات؛ لم تكتمل العملية.",
};

export default async function AdminProductImportExportPage({ searchParams }: { searchParams: Promise<{ imported?: string; error?: string; products?: string }> }) {
  const { db } = await requireAdminPermission("catalog.manage", "/admin/products/import-export");
  const params = await searchParams;
  const productSearch = (params.products || "").trim().replace(/[%_,()[\].]/g, " ").slice(0, 80);
  const productsQuery = productSearch
    ? db.from("products").select("id,name,vendor_id").ilike("name->>ar", `%${productSearch}%`).order("created_at", { ascending: false }).limit(100)
    : Promise.resolve({ data: [], error: null });
  const [{ data: stores, error: storesError }, { data: productRows, error: productsError }, { data: categories, error: categoriesError }] = await Promise.all([
    db.from("vendors").select("id,business_name").eq("status", "approved").order("business_name").limit(1000),
    productsQuery,
    db.from("categories").select("id,name").eq("is_active", true).order("name"),
  ]);
  const storeNames = new Map((stores ?? []).map((store) => [store.id, store.business_name]));
  const products = (productRows ?? []).map((product) => ({ ...product, storeName: storeNames.get(product.vendor_id) || "متجر" }));
  const importedCount = /^\d+$/.test(params.imported ?? "") ? Number(params.imported) : 0;

  return <main dir="rtl" className="mx-auto max-w-6xl">
    <Link href="/admin/products" className="inline-flex items-center gap-2 text-xs font-bold text-[var(--muted)]"><ArrowRight size={15} />العودة إلى المنتجات</Link>
    <header className="mt-4 rounded-3xl bg-gradient-to-l from-[#fff3e4] via-white to-[#f0f6e3] p-6 sm:p-8">
      <div className="flex items-start gap-4"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-[var(--brand-orange)] shadow-sm"><FileSpreadsheet size={23} /></div><div><p className="text-xs font-bold text-[#688d2e]">إدارة الكتالوج</p><h1 className="mt-1 text-2xl font-black sm:text-3xl">استيراد وتصدير المنتجات</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">نزّل تقرير المنتجات حسب المتجر أو للمنصة كاملة، أو اختر المتجر واستورد ملف Excel أو PDF أو CSV بعد معاينة البيانات ومراجعتها.</p></div></div>
    </header>

    {importedCount ? <p role="status" className="mt-4 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm font-bold text-green-900">تم استيراد {importedCount.toLocaleString("ar-EG")} منتج بنجاح.</p> : null}
    {params.error ? <p role="alert" className="mt-4 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-[#9a5811]">{importErrors[params.error] || "تعذر إتمام العملية."}</p> : null}
    {storesError ? <p role="alert" className="mt-4 rounded-2xl bg-orange-50 p-4 text-sm text-[#9a5811]">تعذر تحميل قائمة المتاجر.</p> : null}
    {productsError ? <p role="alert" className="mt-4 rounded-2xl bg-orange-50 p-4 text-sm text-[#9a5811]">تعذر البحث في المنتجات.</p> : null}
    {categoriesError ? <p role="alert" className="mt-4 rounded-2xl bg-orange-50 p-4 text-sm text-[#9a5811]">تعذر تحميل تصنيفات المنتجات.</p> : null}

    <div className="mt-5 grid gap-5">
      <section className="rounded-3xl border border-[var(--line)] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf5db] text-[#5d7c2a]"><Download size={19} /></span><div><h2 className="font-extrabold">تصدير المنتجات</h2><p className="mt-1 text-xs text-[var(--muted)]">اختر نطاق البيانات والصيغة التي تناسبك.</p></div></div>
        <form action="/admin/products/import-export" method="get" className="mt-4 flex flex-wrap gap-2"><input name="products" defaultValue={productSearch} placeholder="ابحث عن منتج لتصدير منتجات محددة" className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--line)] px-3 text-sm" /><button className="min-h-11 rounded-xl border border-[var(--line)] px-4 text-sm font-bold">بحث</button></form>
        <div className="mt-4">{!storesError ? <AdminProductExportControls stores={stores ?? []} products={products} /> : null}</div>
        {productSearch ? <p className="mt-2 text-xs text-[var(--muted)]">تظهر حتى 100 نتيجة مطابقة. اختر المتجر أولاً لتحديد منتجاته، أو صدّر المتجر كاملاً.</p> : null}
        <p className="mt-3 text-xs leading-5 text-[var(--muted)]">الصيغ المتاحة: Excel وPDF وCSV. ملف CSV مُعدّ بترميز UTF‑8 لعرض العربية بصورة سليمة.</p>
      </section>

    </div>

    {!storesError && !categoriesError ? <div className="mt-5 rounded-3xl border border-[var(--line)] bg-white p-4 sm:p-6"><ProductImportWizard
      stores={(stores ?? []).map((store) => ({ id: store.id, name: store.business_name }))}
      categories={categories ?? []}
      apiBase="/api/admin/products/import"
      templateBase="/api/admin/products/import/template"
      backHref="/admin/products"
      csvTemplateHref="/templates/products-import-template.csv"
      showHistory={false}
      allowCsv
      showExtendedFields
    /></div> : null}

    <aside className="mt-5 flex gap-3 rounded-2xl border border-[#e4edcf] bg-[#f7faef] p-4 text-xs leading-5 text-[var(--muted)]"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#749a37]" /><p>يتطلب الاستيراد والتصدير صلاحية إدارة الكتالوج. استخدم القالب لتفادي أخطاء أسماء الأعمدة، ولا ترفع بيانات متجر أو قسم غير معتمد.</p></aside>
  </main>;
}
