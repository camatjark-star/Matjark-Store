import { requireAdminPermission } from "@/lib/auth";
import { financeStatementPdf, financeStatementXlsx, type FinanceExportEntry } from "@/lib/finance-export";
import { resolveFinancePeriod } from "@/lib/finance-period";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const pageSize = 100;
const maxExportRows = 5000;

type StatementPage = {
  total_count: number;
  opening_balance: number;
  period_change: number;
  closing_balance: number;
  items: FinanceExportEntry[];
};

function safeFilename(value: string) {
  return value.normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "store";
}

export async function GET(request: Request) {
  const { db } = await requireAdminPermission("settlements.manage", "/admin/finances");
  const params = new URL(request.url).searchParams;
  const vendorId = params.get("vendor_id") ?? "";
  const format = params.get("format") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(vendorId)) return Response.json({ error: "اختر متجراً صحيحاً." }, { status: 400 });
  if (format !== "xlsx" && format !== "pdf") return Response.json({ error: "صيغة التصدير غير مدعومة." }, { status: 400 });
  const period = resolveFinancePeriod({
    period: params.get("period") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  });
  if (!period) return Response.json({ error: "نطاق التاريخ غير صالح." }, { status: 400 });

  const { data: accountsData, error: accountsError } = await db.rpc("get_admin_merchant_finance_accounts", {
    p_from: period.from,
    p_to: period.to,
  });
  if (accountsError) return Response.json({ error: "تعذر تحميل بيانات الحساب." }, { status: 503 });
  const accounts = (accountsData ?? []) as Array<Record<string, unknown> & { vendor_id: string; business_name: string }>;
  const account = accounts.find((row) => row.vendor_id === vendorId);
  if (!account) return Response.json({ error: "المتجر غير موجود أو غير متاح." }, { status: 404 });

  const firstResult = await db.rpc("get_admin_merchant_finance_statement", {
    p_vendor_id: vendorId, p_from: period.from, p_to: period.to, p_page: 1, p_page_size: pageSize,
  });
  if (firstResult.error || !firstResult.data) return Response.json({ error: "تعذر تحميل كشف الحساب." }, { status: 503 });
  const first = firstResult.data as StatementPage;
  const totalCount = Number(first.total_count || 0);
  if (totalCount > maxExportRows) {
    return Response.json({ error: `يتجاوز كشف الحساب حد التصدير الآمن (${maxExportRows} حركة). قلّص الفترة.` }, { status: 413 });
  }
  const rows: FinanceExportEntry[] = [...(first.items ?? [])];
  const totalPages = Math.ceil(totalCount / pageSize);
  for (let page = 2; page <= totalPages; page += 1) {
    const result = await db.rpc("get_admin_merchant_finance_statement", {
      p_vendor_id: vendorId, p_from: period.from, p_to: period.to, p_page: page, p_page_size: pageSize,
    });
    if (result.error || !result.data) return Response.json({ error: "تعذر إكمال تحميل كشف الحساب للتصدير." }, { status: 503 });
    rows.push(...((result.data as StatementPage).items ?? []));
  }
  if (rows.length !== totalCount) return Response.json({ error: "عدد الحركات تغيّر أثناء التصدير؛ أعد المحاولة." }, { status: 409 });

  const title = `كشف حساب ${account.business_name}`;
  const statementSummary = {
    opening: Number(first.opening_balance || 0),
    sales: Number(account.period_order_value || 0),
    commission: Number(account.platform_commission || 0),
    closing: Number(first.closing_balance || 0),
  };
  const bytes = format === "xlsx"
    ? await financeStatementXlsx(title, `${period.fromDate} — ${period.toDate}`, statementSummary, rows)
    : await financeStatementPdf(title, `${period.fromDate} — ${period.toDate}`, statementSummary, rows);
  const date = new Date().toISOString().slice(0, 10);
  const contentType = format === "xlsx"
    ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    : "application/pdf";
  return new Response(bytes, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="finance-${safeFilename(account.business_name)}-${date}.${format}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
