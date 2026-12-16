"use client";

import { useState, type ReactNode } from "react";
import { BarChart3, Boxes, Building2, CreditCard, Package, Settings, ShieldCheck, Store, Users } from "lucide-react";

export function StoreDetailTabs({ overview, data, owner, products, orders, finance, employees, settings, activity }: {
  overview: ReactNode;
  data: ReactNode;
  owner: ReactNode;
  products: ReactNode;
  orders: ReactNode;
  finance: ReactNode;
  employees: ReactNode;
  settings: ReactNode;
  activity: ReactNode;
}) {
  const [active, setActive] = useState("overview");
  const tabs = [
    { id: "overview", label: "نظرة عامة", icon: BarChart3, content: overview },
    { id: "data", label: "البيانات", icon: Building2, content: data },
    { id: "owner", label: "المالك", icon: ShieldCheck, content: owner },
    { id: "products", label: "المنتجات والأقسام", icon: Package, content: products },
    { id: "orders", label: "الطلبات والمبيعات", icon: Boxes, content: orders },
    { id: "finance", label: "الحسابات المالية", icon: CreditCard, content: finance },
    { id: "employees", label: "الموظفون", icon: Users, content: employees },
    { id: "settings", label: "الإعدادات", icon: Settings, content: settings },
    { id: "activity", label: "سجل النشاط", icon: Store, content: activity },
  ];
  return (
    <div dir="rtl" className="mt-6">
      <div className="sticky top-20 z-20 -mx-1 overflow-x-auto rounded-2xl border border-[var(--line)] bg-white p-1 shadow-sm">
        <div className="flex min-w-max gap-1">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} onClick={() => setActive(id)} aria-pressed={active === id}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-bold ${active === id ? "bg-[var(--ink)] text-white" : "text-[var(--muted)] hover:bg-[var(--surface)]"}`}>
              <Icon size={16} />{label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4">{tabs.find((tab) => tab.id === active)?.content}</div>
    </div>
  );
}
