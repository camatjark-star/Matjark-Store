export const PUBLISHED_VENDOR_STATUS = "approved";

export function isPublicVendorStatus(status: string | null | undefined) {
  return status === PUBLISHED_VENDOR_STATUS;
}

export function vendorAcceptsOrders(status: string | null | undefined, isOpen: boolean | null | undefined) {
  return isPublicVendorStatus(status) && isOpen === true;
}
