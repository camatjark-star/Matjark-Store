"use client";

import { useRef, useState, type MouseEvent } from "react";
import { FileText, X } from "lucide-react";
import { formatPrice, localized } from "@/lib/marketplace";
import { paymentMethodLabel, statusLabel } from "@/lib/localization";

type InvoicePreviewItem = { id: string; product_name: string | Record<string, string>; quantity: number; unit_price: number; tax_amount?: number; discount_amount?: number; total_amount: number };

export function InvoicePreviewButton({ orderId, orderNumber, amount, subtotal, taxAmount, deliveryFee, serviceFee, tipAmount, discountAmount, couponCode, createdAt, items = [], orderStatus, paymentMethod, paymentStatus, notes, customerName, customerEmail, customerPhone, storeName, storePhone, storeAddress }: {
  orderId: string; orderNumber: string; amount?: number; subtotal?: number; taxAmount?: number; deliveryFee?: number; serviceFee?: number; tipAmount?: number; discountAmount?: number; couponCode?: string | null; createdAt?: string; items?: InvoicePreviewItem[];
  orderStatus?: string; paymentMethod?: string | null; paymentStatus?: string | null; notes?: string | null; customerName?: string | null; customerEmail?: string | null; customerPhone?: string | null; storeName?: string; storePhone?: string | null; storeAddress?: string | null;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const invoiceRef = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(false);

  function closeOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) event.currentTarget.close();
  }

  return <>
    <button type="button" onClick={() => { setOpened(true); dialogRef.current?.showModal(); }} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-xs font-bold text-[var(--ink)] transition hover:border-[var(--brand-orange)] hover:text-[var(--brand-orange)]">
      <FileText size={15} />عرض الفاتورة
    </button>
    <dialog ref={dialogRef} aria-labelledby={`invoice-dialog-title-${orderId}`} onClose={() => setOpened(false)} onClick={closeOnBackdrop} className="m-auto h-[min(92dvh,56rem)] w-[min(96vw,72rem)] max-w-none overflow-hidden rounded-2xl border border-[var(--line)] bg-white p-0 text-[var(--ink)] shadow-2xl backdrop:bg-black/60">
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] bg-white px-4 py-3">
          <h2 id={`invoice-dialog-title-${orderId}`} className="min-w-0 truncate text-sm font-extrabold">فاتورة الطلب {orderNumber}</h2>
          <button type="button" onClick={() => dialogRef.current?.close()} aria-label="إغلاق الفاتورة" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"><X size={19} /></button>
        </header>
        {opened ? <div className="min-h-0 flex-1 overflow-y-auto bg-[#f5f6f8] p-3 sm:p-6" dir="rtl">
          <article ref={invoiceRef} className="standard-invoice mx-auto w-full max-w-3xl border border-[var(--line)] bg-white px-5 py-6 text-[var(--ink)] shadow-sm sm:px-10 sm:py-9">
            <header className="flex items-start justify-between gap-4 border-b-2 border-[var(--brand-orange)] pb-5"><div><p className="text-2xl font-black text-[var(--brand-orange)]">متجرك</p><h3 className="mt-2 text-xl font-black">فاتورة طلب</h3><p className="mt-1 text-sm text-[var(--muted)]">{storeName || "متجر"}</p></div><div className="grid gap-2 text-left text-sm"><ReceiptRow label="رقم الفاتورة" value={orderNumber} ltr /><ReceiptRow label="رقم الطلب" value={orderNumber} ltr />{createdAt ? <ReceiptRow label="التاريخ" value={new Date(createdAt).toLocaleString("ar-EG")} /> : null}{orderStatus ? <ReceiptRow label="حالة الطلب" value={statusLabel(orderStatus)} /> : null}</div></header>
            <section className="grid gap-5 border-b border-[var(--line)] py-5 text-sm sm:grid-cols-2"><div className="grid content-start gap-2"><h4 className="mb-1 font-extrabold">بيانات المتجر</h4>{storeName ? <ReceiptRow label="اسم المتجر" value={storeName} /> : null}{storePhone ? <ReceiptRow label="الهاتف" value={storePhone} ltr /> : null}{storeAddress ? <ReceiptRow label="العنوان" value={storeAddress} /> : null}</div>{customerName || customerEmail || customerPhone ? <div className="grid content-start gap-2"><h4 className="mb-1 font-extrabold">بيانات العميل</h4>{customerName ? <ReceiptRow label="اسم العميل" value={customerName} /> : null}{customerEmail ? <ReceiptRow label="البريد الإلكتروني" value={customerEmail} ltr /> : null}{customerPhone ? <ReceiptRow label="الهاتف" value={customerPhone} ltr /> : null}</div> : null}</section>
            <section className="grid gap-3 border-b border-[var(--line)] py-5"><h4 className="font-extrabold">تفاصيل المنتجات</h4>{items.length ? items.map((item, index) => <div key={item.id} className="grid gap-2 border-b border-dashed border-[var(--line)] py-3 text-sm last:border-0"><p className="font-extrabold">{index + 1}. {localized(item.product_name)}</p><ReceiptRow label="الكمية" value={String(item.quantity)} /><ReceiptRow label="سعر الوحدة" value={formatPrice(Number(item.unit_price))} />{Number(item.discount_amount) ? <ReceiptRow label="الخصم" value={formatPrice(Number(item.discount_amount))} /> : null}{Number(item.tax_amount) ? <ReceiptRow label="الضريبة" value={formatPrice(Number(item.tax_amount))} /> : null}<ReceiptRow label="إجمالي المنتج" value={formatPrice(Number(item.total_amount))} strong /></div>) : <p className="text-sm text-[var(--muted)]">لا توجد منتجات مسجلة في هذا الطلب.</p>}</section>
            <section className="ms-auto grid max-w-sm gap-2 border-b border-[var(--line)] py-5 text-sm"><h4 className="mb-1 font-extrabold">ملخص الحساب</h4>{subtotal !== undefined ? <ReceiptRow label="إجمالي المنتجات" value={formatPrice(subtotal)} /> : null}{discountAmount ? <ReceiptRow label={couponCode ? `الخصم (${couponCode})` : "الخصم"} value={`− ${formatPrice(discountAmount)}`} /> : null}{taxAmount ? <ReceiptRow label="الضريبة" value={formatPrice(taxAmount)} /> : null}{serviceFee ? <ReceiptRow label="رسوم الخدمة" value={formatPrice(serviceFee)} /> : null}{deliveryFee !== undefined ? <ReceiptRow label="رسوم التوصيل" value={formatPrice(deliveryFee)} /> : null}{tipAmount ? <ReceiptRow label="الإكرامية" value={formatPrice(tipAmount)} /> : null}<div className="mt-2 border-t-2 border-[var(--ink)] pt-3"><ReceiptRow label="الإجمالي المستحق" value={amount === undefined ? "—" : formatPrice(amount)} strong /></div></section>
            <section className="grid gap-3 border-b border-[var(--line)] py-5 text-sm"><h4 className="font-extrabold">بيانات الدفع</h4>{paymentMethod ? <ReceiptRow label="طريقة الدفع" value={paymentMethodLabel(paymentMethod)} /> : null}{paymentStatus ? <ReceiptRow label="حالة الدفع" value={statusLabel(paymentStatus)} /> : null}</section>
            {notes ? <section className="grid gap-2 border-b border-[var(--line)] py-5 text-sm"><h4 className="font-extrabold">ملاحظات الطلب</h4><p className="whitespace-pre-wrap text-[var(--muted)]">{notes}</p></section> : null}
            <footer className="pt-5 text-center text-sm text-[var(--muted)]">شكراً لتسوقك من متجرك</footer>
          </article>
          <div className="mx-auto mt-4 flex max-w-3xl justify-center print:hidden"><button type="button" onClick={() => { const printWindow = window.open("", "_blank", "width=480,height=800"); if (!printWindow || !invoiceRef.current) return; printWindow.document.title = `فاتورة ${orderNumber}`; printWindow.document.documentElement.lang = "ar"; printWindow.document.documentElement.dir = "rtl"; const style = printWindow.document.createElement("style"); style.textContent = "@page{size:80mm auto;margin:3mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;margin:0;color:#222;font-size:12px}.standard-invoice{width:100%;max-width:none;border:0!important;box-shadow:none!important;padding:0!important}.standard-invoice header{display:flex;justify-content:space-between;gap:8px;border-bottom:2px solid #f69200;padding-bottom:10px}.standard-invoice header>div{max-width:58%}.standard-invoice section{display:block;break-inside:avoid;padding:9px 0;border-bottom:1px dashed #aaa}.standard-invoice section>div{display:block}.standard-invoice .receipt-row{display:flex;justify-content:space-between;gap:8px;margin:5px 0;text-align:right}.standard-invoice .receipt-row span:last-child{max-width:65%;text-align:left}.standard-invoice p{margin:5px 0}"; printWindow.document.head.append(style); printWindow.document.body.append(invoiceRef.current.cloneNode(true)); printWindow.focus(); printWindow.print(); }} className="rounded-lg bg-[var(--brand-orange)] px-5 py-2.5 text-sm font-bold text-white">طباعة الفاتورة الحرارية</button></div>
        </div> : null}
      </div>
    </dialog>
  </>;
}

function ReceiptRow({ label, value, strong = false, ltr = false }: { label: string; value: string; strong?: boolean; ltr?: boolean }) {
  return <div className={`receipt-row flex items-start justify-between gap-4 text-right ${strong ? "font-black" : ""}`}><span className="shrink-0 text-xs text-gray-600">{label}</span><span className="max-w-[68%] break-words text-left" dir={ltr ? "ltr" : undefined}>{value}</span></div>;
}
