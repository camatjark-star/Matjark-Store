import AdminSettingsPage from "../settings/page";

export default function AdminPaymentMethodsPage() {
  return <AdminSettingsPage searchParams={Promise.resolve({ tab: "payments" })} />;
}