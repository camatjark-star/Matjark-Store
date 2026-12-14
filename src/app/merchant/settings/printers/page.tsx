import { requireMerchant } from "@/lib/auth";
import { PrinterSettingsForm } from "@/components/merchant/printer-settings-form";
import { t } from "@/i18n";

export const dynamic = "force-dynamic";
export const metadata = { title: "الطابعات وأجهزة الطباعة", robots: { index: false, follow: false } };

export default async function MerchantPrinterSettingsPage() {
  const { db, vendor } = await requireMerchant();
  const { data, error } = await db.from("printer_settings")
    .select("connection_type,device_name,host,port,paper_width_mm,copies,orientation,print_logo,show_customer,show_barcode,is_default")
    .eq("vendor_id", vendor.id)
    .maybeSingle();
  return <>
    <h1 className="text-2xl font-black">{t("printer.title")}</h1>
    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{t("printer.description")}</p>
    <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm leading-6">{t("printer.limitations")}</div>
    {error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">{t("printer.loadFailed")}</p> : <div className="mt-5"><PrinterSettingsForm vendorId={vendor.id} initialConfig={data}/></div>}
  </>;
}
