export type DeliveryFeeZone = {
  id: string;
  city: string;
  vendor_id: string | null;
  fee: number;
  min_order_amount: number;
  free_shipping_minimum: number | null;
  eta_days_min: number | null;
  eta_days_max: number | null;
};

export type DeliveryFeeSettings = {
  shipping_enabled: boolean;
  default_delivery_fee: number;
  free_shipping_enabled: boolean;
  free_shipping_minimum: number;
  delivery_fee_mode: "single_per_order" | "per_store";
  shipping_paid_by: "customer" | "platform" | "merchant";
  eta_days_min: number;
  eta_days_max: number;
  zones: DeliveryFeeZone[];
};

export type DeliveryGroup = { vendorId: string | null; subtotal: number };

export type DeliveryFeeQuote = {
  fee: number;
  minimumMet: boolean;
  minimumOrderAmount: number | null;
  etaDaysMin: number | null;
  etaDaysMax: number | null;
};

function matchingZone(zones: DeliveryFeeZone[], city: string | null, vendorId?: string | null) {
  if (!city?.trim()) return null;
  return zones
    .filter((zone) => zone.city.trim().toLocaleLowerCase() === city.trim().toLocaleLowerCase()
      && (zone.vendor_id === null || zone.vendor_id === vendorId))
    .sort((a, b) => Number(Boolean(b.vendor_id)) - Number(Boolean(a.vendor_id)) || a.id.localeCompare(b.id))[0] ?? null;
}

function etaValue(value: number | null, fallback: number) {
  const candidate = Number(value ?? fallback);
  return Number.isInteger(candidate) && candidate > 0 ? candidate : null;
}

export function calculateDeliveryFeeQuote({
  settings,
  city,
  groups,
  orderSubtotal,
}: {
  settings: DeliveryFeeSettings;
  city: string | null;
  groups: DeliveryGroup[];
  orderSubtotal: number;
}): DeliveryFeeQuote {
  const enabled = settings.shipping_enabled;
  const zoneFor = (vendorId?: string | null) => matchingZone(settings.zones, city, vendorId);
  const groupedShipments = new Map<string, DeliveryGroup>();
  for (const group of groups) {
    const key = group.vendorId ?? "__central_local__";
    const existing = groupedShipments.get(key);
    if (existing) existing.subtotal += group.subtotal;
    else groupedShipments.set(key, { vendorId: group.vendorId, subtotal: group.subtotal });
  }
  const shipmentGroups = [...groupedShipments.values()];

  if (!enabled) return { fee: 0, minimumMet: true, minimumOrderAmount: null, etaDaysMin: null, etaDaysMax: null };

  const sharedZone = settings.delivery_fee_mode === "single_per_order"
    ? matchingZone(settings.zones.filter((zone) => zone.vendor_id === null), city)
    : null;
  const selectedZones = settings.delivery_fee_mode === "single_per_order"
    ? [sharedZone]
    : shipmentGroups.map((group) => zoneFor(group.vendorId));
  const zoneMinimumChecks = selectedZones.flatMap((zone, index) => {
    if (!zone || zone.min_order_amount <= 0) return [];
    const amount = settings.delivery_fee_mode === "single_per_order" ? orderSubtotal     : shipmentGroups[index]?.subtotal ?? 0;
    return amount < zone.min_order_amount ? [{ amount: zone.min_order_amount }] : [];
  });
  const minimumOrderAmount = zoneMinimumChecks.length
    ? Math.max(...zoneMinimumChecks.map((check) => check.amount))
    : null;

  let fee = 0;
  if (settings.shipping_paid_by === "customer") {
    if (settings.delivery_fee_mode === "single_per_order") {
      fee = Math.max(0, Number(sharedZone?.fee ?? settings.default_delivery_fee) || 0);
      if (sharedZone?.free_shipping_minimum !== null && sharedZone?.free_shipping_minimum !== undefined
        && orderSubtotal >= sharedZone.free_shipping_minimum) fee = 0;
      if (settings.free_shipping_enabled && orderSubtotal >= settings.free_shipping_minimum) fee = 0;
    } else {
      fee = shipmentGroups.reduce((sum, group, index) => {
        const zone = selectedZones[index];
        let vendorFee = Math.max(0, Number(zone?.fee ?? settings.default_delivery_fee) || 0);
        if (zone?.free_shipping_minimum !== null && zone?.free_shipping_minimum !== undefined
          && group.subtotal >= zone.free_shipping_minimum) vendorFee = 0;
        if (settings.free_shipping_enabled && group.subtotal >= settings.free_shipping_minimum) vendorFee = 0;
        return sum + vendorFee;
      }, 0);
    }
  }

  const etaZones = settings.delivery_fee_mode === "single_per_order"
    ? [sharedZone]
    : selectedZones;
  const etaMins = etaZones.map((zone) => etaValue(zone?.eta_days_min ?? null, settings.eta_days_min)).filter((value): value is number => value !== null);
  const etaMaxes = etaZones.map((zone) => etaValue(zone?.eta_days_max ?? null, settings.eta_days_max)).filter((value): value is number => value !== null);
  const etaDaysMin = etaMins.length ? Math.max(...etaMins) : null;
  const etaDaysMax = etaMaxes.length ? Math.max(...etaMaxes) : null;

  return {
    fee,
    minimumMet: minimumOrderAmount === null,
    minimumOrderAmount,
    etaDaysMin,
    etaDaysMax,
  };
}
