export type MapsOrderAccessInput = {
  userId: string;
  role: string;
  customerId: string;
  driverId: string | null;
  adminPermission: boolean;
};

export function canAccessMapsOrder({ userId, role, customerId, driverId, adminPermission }: MapsOrderAccessInput) {
  return role === "super_admin"
    || (role === "admin" && adminPermission)
    || customerId === userId
    || (role === "driver" && driverId === userId);
}

