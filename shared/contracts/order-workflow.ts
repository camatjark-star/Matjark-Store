export const ORDER_STATUS_OPTIONS = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "refunded",
] as const;

export const EDITABLE_ORDER_STATUSES = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;

const ACTIVE_ORDER_STATUSES = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "out_for_delivery",
] as const;

export function getOrderStatusChoices(currentStatus: string) {
  if (!ACTIVE_ORDER_STATUSES.some((status) => status === currentStatus)) return [];
  return EDITABLE_ORDER_STATUSES.filter((status) => status !== currentStatus);
}
