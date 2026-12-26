export type DropshippingProviderCode = "aliexpress" | "alibaba" | "dsers";
export type DropshippingCapability =
  | "search_products"
  | "read_product"
  | "read_variants"
  | "read_inventory"
  | "read_shipping_quote"
  | "create_supplier_order"
  | "read_tracking"
  | "webhooks";

export type ProviderReadiness = "pending_credentials" | "pending_approval" | "unsupported_current_api";

export type ProviderDefinition = {
  code: DropshippingProviderCode;
  nameAr: string;
  readiness: ProviderReadiness;
  supportedCapabilities: readonly DropshippingCapability[];
  explanationAr: string;
};

/**
 * Capabilities stay empty until the provider's currently approved API contract
 * and account scopes are configured. This prevents UI code from treating an
 * API-shaped placeholder as a working supplier integration.
 */
export const dropshippingProviders: Record<DropshippingProviderCode, ProviderDefinition> = {
  aliexpress: {
    code: "aliexpress",
    nameAr: "AliExpress",
    readiness: "unsupported_current_api",
    supportedCapabilities: [],
    explanationAr: "توثيق Dropshipping API المتاح من Open Platform يضع هذا المسار ضمن التوثيق المهجور؛ لن تُرسل إليه طلبات.",
  },
  alibaba: {
    code: "alibaba",
    nameAr: "Alibaba.com",
    readiness: "pending_approval",
    supportedCapabilities: [],
    explanationAr: "يتطلب ربطًا ومجموعة صلاحيات يوافق عليها Open Platform. لم يتم اعتماد صلاحيات التوريد لهذا التطبيق بعد.",
  },
  dsers: {
    code: "dsers",
    nameAr: "DSers",
    readiness: "pending_approval",
    supportedCapabilities: [],
    explanationAr: "واجهات DSers الحالية مخصصة لتطبيق Channel أو Supplier مع اعتماد المطور؛ لا يوجد حساب تطبيق معتمد لهذا المشروع.",
  },
};

export class ProviderCapabilityUnavailableError extends Error {
  constructor(readonly provider: DropshippingProviderCode, readonly capability: DropshippingCapability) {
    super(`Provider capability is not enabled: ${provider}/${capability}`);
    this.name = "ProviderCapabilityUnavailableError";
  }
}

export function hasProviderCapability(
  provider: DropshippingProviderCode,
  capability: DropshippingCapability,
) {
  return dropshippingProviders[provider].supportedCapabilities.includes(capability);
}

export function providerStatusLabel(readiness: ProviderReadiness) {
  switch (readiness) {
    case "pending_credentials": return "بانتظار بيانات الربط";
    case "pending_approval": return "بانتظار اعتماد المنصة";
    case "unsupported_current_api": return "الواجهة الرسمية المتاحة مهجورة";
  }
}
