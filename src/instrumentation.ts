export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getMapsEnvironmentStatus } = await import("@/lib/maps/config");
  const status = getMapsEnvironmentStatus();
  const missing: string[] = [];
  if (!status.serverProvider) missing.push("MAPS_PROVIDER");
  if (!status.browserProvider) missing.push("NEXT_PUBLIC_MAPS_PROVIDER");
  if (!status.browserKeyConfigured) missing.push("NEXT_PUBLIC_MAPS_API_KEY");
  if (!status.serverKeyConfigured) missing.push("MAPS_SERVER_API_KEY");
  if (status.serverProvider && status.browserProvider && !status.providersMatch) missing.push("provider names must match");
  if ((status.serverProvider || status.browserProvider) && !status.providerSupported) missing.push("supported provider: google");
  if (missing.length) console.warn("Matjark Maps configuration is incomplete; map features are disabled until configured.", { missing });
}

