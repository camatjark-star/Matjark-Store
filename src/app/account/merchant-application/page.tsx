import { redirect } from "next/navigation";
export const metadata = { title: "طلب التاجر", robots: { index: false, follow: false } };
export default function MerchantApplicationPage() { redirect("/become-merchant"); }

