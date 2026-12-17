import { requireMerchant } from "@/lib/auth";
import { financeStatementPdf, financeStatementXlsx, type FinanceExportEntry } from "@/lib/finance-export";
import { resolveFinancePeriod } from "@/lib/finance-period";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const pageSize = 100;
const maxExportRows = 5000;

type StatementPage = {
  total_count: number;
  opening_balance: number;
  closing_balance: number;
  items: FinanceExportEntry[];
};

function safeFilename(value: string) {
  return value.normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "store";
}

export async function GET(request: Request) {
  const { db, vendor } = await requireMerchant();
  const params = new URL(request.url).searchParams;
  const format = params.get("format") ?? "";
  if (format !== "xlsx" && format !== "pdf") return Response.json({ error: "صيغة التصدير غير مدعومة." }, { status: 400 });
  const period = resolveFinancePeriod({
    period: params.get("period") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  });
  if (!period) return Response.json({ error: "نطاق التاريخ غير صالح." }, { status: 400 });

  const [firstResult, summaryResult] = await Promise.all([
    db.rpc("get_merchant_finance_statement", {
      p_vendor_id: vendor.id, p_from: period.from, p_to: period.to, p_page: 1, p_page_size: pageSize,
    }),
    db.rpc("get_merchant_finance_period_summary", {
      p_vendor_id: vendor.id, p_from: period.from, p_to: period.to,
    }),
  ]);
  if (firstResult.error || !firstResult.data || summaryResult.error) {
    return Response.json({ error: "تعذر تحميل كشف الحساب." }, { status: 503 });
  }
  const first = firstResult.data as StatementPage;
  const totalCount = Number(first.total_count || 0);
  if (totalCount > maxExportRows) {
    return Response.json({ error: `يتجاوز كشف الحساب حد التصدير الآمن (${maxExportRows} حركة). قلّص الفترة.` }, { status: 413 });
  }
  const rows: FinanceExportEntry[] = [...(first.items ?? [])];
  const totalPages = Math.ceil(totalCount / pageSize);
  for (let page = 2; page <= totalPages; page += 1) {
    const result = await db.rpc("get_merchant_finance_statement", {
      p_vendor_id: vendor.id, p_from: period.from, p_to: period.to, p_page: page, p_page_size: pageSize,
    });
    if (result.error || !result.data) return Response.json({ error: "تعذر إكمال تحميل كشف الحساب للتصدير." }, { status: 503 });
    rows.push(...((result.data as StatementPage).items ?? []));
  }
  if (rows.length !== totalCount) return Response.json({ error: "عدد الحركات تغيّر أثناء التصدير؛ أعد المحاولة." }, { status: 409 });
  const periodSummary = (Array.isArray(summaryResult.data) ? summaryResult.data[0] : summaryResult.data) as { period_order_value?: number; period_commission?: number } | null;
  const summary = {
    opening: Number(first.opening_balance || 0),
    sales: Number(periodSummary?.period_order_value || 0),
    commission: Number(periodSummary?.period_commission || 0),
    closing: Number(first.closing_balance || 0),
  };
  const title = `كشف حساب ${vendor.business_name}`;
  const bytes = format === "xlsx"
    ? await financeStatementXlsx(title, `${period.fromDate} — ${period.toDate}`, summary, rows)
    : await financeStatementPdf(title, `${period.fromDate} — ${period.toDate}`, summary, rows);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(bytes, {
    headers: {
      "Content-Type": format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
      "Content-Disposition": `attachment; filename="finance-${safeFilename(vendor.business_name)}-${date}.${format}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
