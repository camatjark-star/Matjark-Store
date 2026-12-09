import { notFound, redirect } from "next/navigation";

// Keep legacy dashboard links working while each section has a dedicated page.
export default async function LegacyAdminSection({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section = [] } = await params;
  if (section.length === 1 && section[0] === "reports") {
    redirect("/admin/reports");
  }
  notFound();
}
