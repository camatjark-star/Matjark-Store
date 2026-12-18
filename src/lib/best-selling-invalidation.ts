export type OrderStatus =
  | "pending"
  | "accepted"
  | "preparing"
  | "ready"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "refunded";

export function orderStatusAffectsBestSelling(previousStatus: OrderStatus, nextStatus: OrderStatus) {
  return previousStatus === "delivered"
    || nextStatus === "delivered"
    || previousStatus === "cancelled"
    || nextStatus === "cancelled"
    || previousStatus === "refunded"
    || nextStatus === "refunded";
}
