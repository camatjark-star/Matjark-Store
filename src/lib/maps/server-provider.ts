import "server-only";
import type { MapsProvider } from "@/lib/maps/contracts";
import { getMapsProviderId } from "@/lib/maps/config";
import { googleMapsProvider } from "@/lib/maps/providers/google-server";

const providers: Record<"google", MapsProvider> = { google: googleMapsProvider };

export function getServerMapsProvider() {
  return providers[getMapsProviderId()];
}

