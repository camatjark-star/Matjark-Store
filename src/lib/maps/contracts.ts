export type MapsProviderId = "google";

export type Coordinates = {
  latitude: number;
  longitude: number;
};

export type MapsRoute = {
  distanceMeters: number;
  durationSeconds: number;
  encodedPolyline: string;
};

export type MapsPlaceSuggestion = {
  placeId: string;
  description: string;
};

export type MapsPlace = {
  placeId: string;
  formattedAddress: string;
  coordinates: Coordinates;
  city: string | null;
};

export type MapsProvider = {
  routes: {
    computeRoute(origin: Coordinates, destination: Coordinates): Promise<MapsRoute>;
  };
  places: {
    autocomplete(input: string, sessionToken: string): Promise<MapsPlaceSuggestion[]>;
    getPlace(placeId: string, sessionToken: string): Promise<MapsPlace>;
  };
  geocoding: {
    reverse(coordinates: Coordinates): Promise<MapsPlace>;
    forward(address: string): Promise<MapsPlace>;
  };
};

export function isValidCoordinates(value: unknown): value is Coordinates {
  if (!value || typeof value !== "object") return false;
  const point = value as Record<string, unknown>;
  return typeof point.latitude === "number"
    && Number.isFinite(point.latitude)
    && point.latitude >= -90
    && point.latitude <= 90
    && typeof point.longitude === "number"
    && Number.isFinite(point.longitude)
    && point.longitude >= -180
    && point.longitude <= 180;
}

