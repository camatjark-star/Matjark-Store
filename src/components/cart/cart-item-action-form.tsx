"use client";

import { useFormStatus } from "react-dom";
import { updateCartItem } from "@/app/actions";
import { RemoveCartItemButton } from "@/components/cart/remove-cart-item-button";

async function updateCartAndRefreshBadge(formData: FormData) {
  try {
    await updateCartItem(formData);
  } finally {
    window.dispatchEvent(new Event("matjark:cart-updated"));
  }
}

function UpdateQuantityButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} aria-busy={pending} className="min-h-11 rounded-lg px-2 text-xs font-bold text-[var(--brand-orange)] disabled:opacity-60">{pending ? "جارٍ التحديث…" : "تحديث الكمية"}</button>;
}

export function CartItemActionForm({ itemId, quantity, itemName }: { itemId: string; quantity: number; itemName: string }) {
  const remove = quantity === 0;
  return <form action={updateCartAndRefreshBadge} className={remove ? "justify-self-end" : "mt-2 flex flex-wrap items-center gap-2"}>
    <input type="hidden" name="item_id" value={itemId}/>
    {remove ? <><input type="hidden" name="quantity" value="0"/><RemoveCartItemButton itemName={itemName}/></> : <><label className="sr-only" htmlFor={`qty-${itemId}`}>الكمية</label><input id={`qty-${itemId}`} type="number" name="quantity" min="1" max="99" defaultValue={quantity} className="h-11 w-16 rounded-lg border border-[var(--line)] bg-white px-2 text-sm"/><UpdateQuantityButton/></>}
  </form>;
}
