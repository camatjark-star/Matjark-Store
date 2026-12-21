import "server-only";
import type { MapsProviderId } from "@/lib/maps/contracts";

export type MapsEnvironmentStatus = {
  serverProvider: string | null;
  browserProvider: string | null;
  browserKeyConfigured: boolean;
  serverKeyConfigured: boolean;
  providersMatch: boolean;
  providerSupported: boolean;
};

export function getMapsEnvironmentStatus(): MapsEnvironmentStatus {
  const serverProvider = process.env.MAPS_PROVIDER?.trim().toLowerCase() || null;
  const browserProvider = process.env.NEXT_PUBLIC_MAPS_PROVIDER?.trim().toLowerCase() || null;
  return {
    serverProvider,
    browserProvider,
    browserKeyConfigured: Boolean(process.env.NEXT_PUBLIC_MAPS_API_KEY?.trim()),
    serverKeyConfigured: Boolean(process.env.MAPS_SERVER_API_KEY?.trim()),
    providersMatch: Boolean(serverProvider && browserProvider && serverProvider === browserProvider),
    providerSupported: serverProvider === "google" && browserProvider === "google",
  };
}

export function getMapsProviderId(): MapsProviderId {
  const status = getMapsEnvironmentStatus();
  if (!status.providerSupported || !status.providersMatch) {
    throw new Error("MAPS_PROVIDER_NOT_CONFIGURED");
  }
  return "google";
}

export function getGoogleServerApiKey(): string {
  getMapsProviderId();
  const apiKey = process.env.MAPS_SERVER_API_KEY?.trim();
  if (!apiKey) throw new Error("MAPS_SERVER_KEY_MISSING");
  return apiKey;
}

