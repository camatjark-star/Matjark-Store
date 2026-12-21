import { createHash } from "node:crypto";

export type CheckoutLineIdentity = {
  cartId: string;
  cartItemId: string;
  variantId: string | null;
  quantity: number;
  couponId: string | null;
};

function compareText(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** A stable operation key for one immutable cart-line snapshot, shared by checkout tabs. */
export function createCheckoutOperationKey(customerId: string, lines: CheckoutLineIdentity[]) {
  const snapshot = [...lines]
    .sort((left, right) => compareText(left.cartId, right.cartId) || compareText(left.cartItemId, right.cartItemId))
    .map((line) => `${line.cartId}/${line.cartItemId}/${line.variantId ?? ""}/${line.quantity}/${line.couponId ?? ""}`)
    .join("|");

  return createHash("md5").update(`${customerId}:${snapshot || "empty"}`).digest("hex");
}
