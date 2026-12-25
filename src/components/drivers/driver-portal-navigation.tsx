"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, House, MapPinned, PackageOpen, UserRound } from "lucide-react";

const links = [
  { label: "الرئيسية", href: "/driver", Icon: House },
  { label: "العروض", href: "/driver/offers", Icon: PackageOpen },
  { label: "طلباتي", href: "/driver/orders", Icon: ClipboardList },
  { label: "الخريطة", href: "/driver/map", Icon: MapPinned },
  { label: "ملفي", href: "/driver/profile", Icon: UserRound },
];

export function DriverMobileNavigation() {
  const pathname = usePathname();
  return <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--line)] bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_26px_rgba(25,31,38,.12)] backdrop-blur-xl sm:hidden" aria-label="تنقل السائق للهاتف">
    {links.map(({ label, href, Icon }) => {
      const active = href === "/driver" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
      return <Link key={href} href={href} prefetch={false} aria-current={active ? "page" : undefined} className={`flex min-h-16 touch-manipulation flex-col items-center justify-center gap-1 rounded-t-xl px-1 text-center text-[11px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-orange)] ${active ? "bg-orange-50 text-orange-800" : "text-[var(--muted)] hover:bg-[var(--surface)]"}`}>
        <Icon size={19} strokeWidth={active ? 2.6 : 2} aria-hidden="true"/><span>{label}</span>
      </Link>;
    })}
  </nav>;
}
