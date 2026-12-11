import picksFile from "@/data/picks.json";
import { getPlace, searchPlaces } from "./places";
import type { Place, Preferences } from "./types";

/**
 * Our own curated picks (data/picks.json). Only our notes and Google place IDs are stored;
 * ratings, photos and addresses are always fetched live from Google.
 */

export type CuratedPick = {
  name: string;
  query: string;
  area: string;
  kind: "food" | "sight" | "activity" | "nightlife" | "coffee" | "shopping";
  cuisine: string;
  price: string;
  tags: string[];
  dietary: string[];
  note: string;
  reviewLinks: { label: string; url: string }[];
  placeId?: string;
};

const PICKS: CuratedPick[] = ((picksFile as { picks?: CuratedPick[] }).picks || []).filter((p) => p && p.name);

const ANYWHERE = "Anywhere in Chicagoland";

function score(p: CuratedPick, prefs: Preferences): number {
  let s = 0;

  // Area: strong boost for the traveller's base, small nudge when they're open to anywhere.
  if (prefs.area === ANYWHERE) s += 1;
  else if (p.area === prefs.area) s += 5;
  else s -= 2;

  // The traveller's own words ("steakhouse", "Thai") matter more than broad interests.
  const likeWords = prefs.likes.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
  const about = `${p.name} ${p.cuisine} ${p.tags.join(" ")} ${p.note}`.toLowerCase();
  if (likeWords.some((w) => about.includes(w.replace(/s$/, "")))) s += 4;

  // Interests map straight onto tags (tags use the form's interest names).
  for (const i of prefs.interests) if (p.tags.includes(i)) s += 3;

  // Group fit
  const family = prefs.group === "Family with kids";
  if (family && p.tags.includes("Family & kids")) s += 2;
  if (family && (p.kind === "nightlife" || p.tags.includes("Nightlife"))) s -= 10;

  // Budget only matters for places you pay to eat/drink at
  if ((p.kind === "food" || p.kind === "nightlife") && p.price) {
    const over = p.price.length - prefs.budget.length;
    if (over >= 2) s -= 6;
    else if (over === 1) s -= 2;
  }

  // Dietary: reward explicit matches, gently down-rank food places that don't list it.
  for (const d of prefs.dietary) {
    if (p.dietary.includes(d)) s += 3;
    else if (p.kind === "food" && ["Vegetarian", "Vegan", "Halal", "Kosher"].includes(d)) s -= 3;
  }
  if (prefs.dietary.includes("No alcohol") && (p.tags.includes("Breweries") || p.kind === "nightlife")) s -= 10;

  // Anything the traveller said to skip
  const skip = prefs.dislikes.toLowerCase();
  if (skip) {
    const words = `${p.name} ${p.cuisine}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
    if (words.some((w) => skip.includes(w))) s -= 20;
  }
  return s;
}

/** Pick the best-fitting curated places: up to 4 food/drink and 3 things to do. */
export function choosePicks(prefs: Preferences): CuratedPick[] {
  const ranked = PICKS.map((p) => ({ p, s: score(p, prefs) }))
    .filter((x) => x.s >= 3)
    // small random tie-breaker so equally good picks rotate between plans
    .map((x) => ({ ...x, r: x.s + Math.random() * 0.9 }))
    .sort((a, b) => b.r - a.r);
  const eat = ranked.filter((x) => x.p.kind === "food" || x.p.kind === "coffee").slice(0, 4);
  const doIt = ranked.filter((x) => x.p.kind !== "food" && x.p.kind !== "coffee").slice(0, 3);
  return [...eat, ...doIt].map((x) => x.p);
}

/** Look a pick up on Google (by stored place ID when we have one) and attach our note. */
export async function resolvePick(p: CuratedPick): Promise<Place | null> {
  const category = p.kind === "food" || p.kind === "coffee" ? "food" : p.kind;
  const place = p.placeId ? await getPlace(p.placeId, category) : (await searchPlaces(p.query, 1, category))[0] || null;
  if (!place) return null;
  place.pick = { note: p.note, reviewLinks: p.reviewLinks || [] };
  return place;
}
