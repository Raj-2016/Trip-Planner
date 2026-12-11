import type { Place } from "./types";

/**
 * Google Places API (New) — Text Search.
 * Results are fetched live per request and never stored (Google's terms only allow caching place IDs).
 */

// Rough Chicagoland box: Joliet/Naperville in the SW to Lake County in the north, lakefront on the east.
const CHICAGOLAND = {
  rectangle: {
    low: { latitude: 41.45, longitude: -88.4 },
    high: { latitude: 42.5, longitude: -87.5 },
  },
};

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.primaryTypeDisplayName",
  "places.googleMapsUri",
  "places.websiteUri",
  "places.editorialSummary",
  "places.photos",
  "places.businessStatus",
].join(",");

const PRICE: Record<string, string> = {
  PRICE_LEVEL_FREE: "Free",
  PRICE_LEVEL_INEXPENSIVE: "$",
  PRICE_LEVEL_MODERATE: "$$",
  PRICE_LEVEL_EXPENSIVE: "$$$",
  PRICE_LEVEL_VERY_EXPENSIVE: "$$$$",
};

type RawPlace = {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  primaryTypeDisplayName?: { text?: string };
  googleMapsUri?: string;
  websiteUri?: string;
  editorialSummary?: { text?: string };
  photos?: { name: string; authorAttributions?: { displayName?: string; uri?: string }[] }[];
  businessStatus?: string;
};

export async function searchPlaces(textQuery: string, maxResults = 5, category?: string): Promise<Place[]> {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY as string,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify({
      textQuery,
      maxResultCount: maxResults,
      locationRestriction: CHICAGOLAND,
      languageCode: "en",
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    throw new Error(`Google Places error ${res.status}: ${body}`);
  }
  const data = (await res.json()) as { places?: RawPlace[] };
  return (data.places || []).filter((p) => p.businessStatus !== "CLOSED_PERMANENTLY").map((p) => toPlace(p, category));
}

/** Place Details (New) by stored place ID. Returns null if the place is gone or permanently closed. */
export async function getPlace(placeId: string, category?: string): Promise<Place | null> {
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=en`, {
    headers: {
      "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY as string,
      "X-Goog-FieldMask": FIELD_MASK.replace(/places\./g, ""),
    },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const p = (await res.json()) as RawPlace;
  if (!p.id || p.businessStatus === "CLOSED_PERMANENTLY") return null;
  return toPlace(p, category);
}

function toPlace(p: RawPlace, category?: string): Place {
  const photo = p.photos?.[0];
  return {
    id: p.id,
    name: p.displayName?.text || "Unnamed place",
    address: p.formattedAddress || "",
    rating: p.rating,
    ratingCount: p.userRatingCount,
    priceLevel: p.priceLevel ? PRICE[p.priceLevel] : undefined,
    type: p.primaryTypeDisplayName?.text,
    mapsUrl: p.googleMapsUri,
    website: p.websiteUri,
    summary: p.editorialSummary?.text,
    photo: photo
      ? {
          name: photo.name,
          attributions: (photo.authorAttributions || []).map((a) => ({
            displayName: a.displayName || "Google user",
            uri: a.uri,
          })),
        }
      : undefined,
    category,
    videos: [],
  };
}
