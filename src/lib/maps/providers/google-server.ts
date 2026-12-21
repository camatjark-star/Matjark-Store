import "server-only";
import type { Coordinates, MapsPlace, MapsPlaceSuggestion, MapsRoute, MapsProvider } from "@/lib/maps/contracts";
import { getGoogleServerApiKey } from "@/lib/maps/config";

type GoogleRouteResponse = {
  routes?: Array<{
    distanceMeters?: number;
    duration?: string;
    polyline?: { encodedPolyline?: string };
  }>;
  error?: { message?: string };
};

function durationToSeconds(value: string | undefined) {
  const match = value?.match(/^(\d+(?:\.\d+)?)s$/);
  return match ? Math.max(0, Math.round(Number(match[1]))) : 0;
}

async function googleFetch(url: URL | string, init: RequestInit) {
  const response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error("MAPS_PROVIDER_REQUEST_FAILED");
  return response;
}

function cityFromComponents(components: Array<{ longText?: string; types?: string[] }> | undefined) {
  const preferredTypes = ["locality", "administrative_area_level_2", "administrative_area_level_1"];
  for (const type of preferredTypes) {
    const match = components?.find((component) => component.types?.includes(type));
    if (match?.longText) return match.longText;
  }
  return null;
}

export const googleMapsProvider: MapsProvider = {
  routes: {
    async computeRoute(origin: Coordinates, destination: Coordinates): Promise<MapsRoute> {
      const apiKey = getGoogleServerApiKey();
      const response = await googleFetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
        },
        body: JSON.stringify({
          origin: { location: { latLng: { latitude: origin.latitude, longitude: origin.longitude } } },
          destination: { location: { latLng: { latitude: destination.latitude, longitude: destination.longitude } } },
          travelMode: "DRIVE",
          routingPreference: "TRAFFIC_AWARE",
          computeAlternativeRoutes: false,
          languageCode: "ar-EG",
          units: "METRIC",
        }),
      });
      const data = await response.json() as GoogleRouteResponse;
      const route = data.routes?.[0];
      if (!route?.distanceMeters || !route.duration || !route.polyline?.encodedPolyline) {
        throw new Error("MAPS_ROUTE_UNAVAILABLE");
      }
      return {
        distanceMeters: route.distanceMeters,
        durationSeconds: durationToSeconds(route.duration),
        encodedPolyline: route.polyline.encodedPolyline,
      };
    },
  },
  places: {
    async autocomplete(input: string, sessionToken: string): Promise<MapsPlaceSuggestion[]> {
      const response = await googleFetch("https://places.googleapis.com/v1/places:autocomplete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": getGoogleServerApiKey(),
          "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text",
        },
        body: JSON.stringify({ input, sessionToken, includedRegionCodes: ["eg"], languageCode: "ar" }),
      });
      const data = await response.json() as {
        suggestions?: Array<{ placePrediction?: { placeId?: string; text?: { text?: string } } }>;
      };
      return (data.suggestions ?? []).flatMap((suggestion) => {
        const prediction = suggestion.placePrediction;
        return prediction?.placeId && prediction.text?.text
          ? [{ placeId: prediction.placeId, description: prediction.text.text }]
          : [];
      }).slice(0, 5);
    },
    async getPlace(placeId: string, sessionToken: string): Promise<MapsPlace> {
      const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
      url.searchParams.set("sessionToken", sessionToken);
      url.searchParams.set("languageCode", "ar");
      const response = await googleFetch(url, {
        headers: {
          "X-Goog-Api-Key": getGoogleServerApiKey(),
          "X-Goog-FieldMask": "id,formattedAddress,location,addressComponents",
        },
      });
      const data = await response.json() as {
        id?: string;
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
        addressComponents?: Array<{ longText?: string; types?: string[] }>;
      };
      if (!data.id || !data.formattedAddress || typeof data.location?.latitude !== "number" || typeof data.location.longitude !== "number") {
        throw new Error("MAPS_PLACE_UNAVAILABLE");
      }
      return {
        placeId: data.id,
        formattedAddress: data.formattedAddress,
        coordinates: { latitude: data.location.latitude, longitude: data.location.longitude },
        city: cityFromComponents(data.addressComponents),
      };
    },
  },
  geocoding: {
    async reverse(coordinates: Coordinates): Promise<MapsPlace> {
      const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
      url.searchParams.set("latlng", `${coordinates.latitude},${coordinates.longitude}`);
      url.searchParams.set("language", "ar");
      url.searchParams.set("region", "eg");
      url.searchParams.set("key", getGoogleServerApiKey());
      const response = await googleFetch(url, { headers: { Accept: "application/json" } });
      const data = await response.json() as {
        status?: string;
        results?: Array<{
          place_id?: string;
          formatted_address?: string;
          address_components?: Array<{ long_name?: string; types?: string[] }>;
        }>;
      };
      const result = data.status === "OK" ? data.results?.[0] : null;
      if (!result?.formatted_address) throw new Error("MAPS_GEOCODING_UNAVAILABLE");
      const components = result.address_components?.map((component) => ({ longText: component.long_name, types: component.types }));
      return {
        placeId: result.place_id ?? "",
        formattedAddress: result.formatted_address,
        coordinates,
        city: cityFromComponents(components),
      };
    },
    async forward(address: string): Promise<MapsPlace> {
      const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
      url.searchParams.set("address", address);
      url.searchParams.set("language", "ar");
      url.searchParams.set("region", "eg");
      url.searchParams.set("key", getGoogleServerApiKey());
      const response = await googleFetch(url, { headers: { Accept: "application/json" } });
      const data = await response.json() as {
        status?: string;
        results?: Array<{
          place_id?: string;
          formatted_address?: string;
          geometry?: { location?: { lat?: number; lng?: number } };
          address_components?: Array<{ long_name?: string; types?: string[] }>;
        }>;
      };
      const result = data.status === "OK" ? data.results?.[0] : null;
      const latitude = result?.geometry?.location?.lat;
      const longitude = result?.geometry?.location?.lng;
      if (!result?.formatted_address || typeof latitude !== "number" || typeof longitude !== "number") {
        throw new Error("MAPS_GEOCODING_UNAVAILABLE");
      }
      const components = result.address_components?.map((component) => ({ longText: component.long_name, types: component.types }));
      return {
        placeId: result.place_id ?? "",
        formattedAddress: result.formatted_address,
        coordinates: { latitude, longitude },
        city: cityFromComponents(components),
      };
    },
  },
};

