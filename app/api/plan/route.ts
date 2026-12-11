import { NextRequest, NextResponse } from "next/server";
import { completeJson, llmConfigError } from "@/lib/llm";
import { searchPlaces } from "@/lib/places";
import { curatedFor, parseSavedLinks, webVideosFor, type SavedLink } from "@/lib/videos";
import { allow } from "@/lib/ratelimit";
import { choosePicks, resolvePick } from "@/lib/picks";
import { saveSubmissions, toSubmission } from "@/lib/submissions";
import type { DayPlan, Pick, Place, Plan, Preferences } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const BUDGETS = ["$", "$$", "$$$", "$$$$"];
const PACES = ["relaxed", "balanced", "packed"];

function clean(input: Partial<Preferences>): Preferences {
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  const list = (v: unknown) =>
    Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 15).map((x) => x.slice(0, 40)) : [];
  return {
    name: str(input.name, 40),
    days: Math.min(5, Math.max(1, Math.round(Number(input.days) || 2))),
    area: str(input.area, 80) || "Anywhere in Chicagoland",
    interests: list(input.interests),
    likes: str(input.likes, 600),
    dislikes: str(input.dislikes, 600),
    dietary: list(input.dietary),
    budget: (BUDGETS.includes(input.budget as string) ? input.budget : "$$") as Preferences["budget"],
    pace: (PACES.includes(input.pace as string) ? input.pace : "balanced") as Preferences["pace"],
    group: str(input.group, 60) || "Couple",
    savedLinks: str(input.savedLinks, 4000),
  };
}

function profileText(p: Preferences): string {
  return [
    `Trip length: ${p.days} day(s)`,
    `Base area: ${p.area}`,
    `Travelling as: ${p.group}`,
    `Pace: ${p.pace}`,
    `Budget: ${p.budget}`,
    `Interests: ${p.interests.join(", ") || "not specified"}`,
    `Dietary needs: ${p.dietary.join(", ") || "none"}`,
    `Likes (their words): ${p.likes || "-"}`,
    `Dislikes / avoid (their words): ${p.dislikes || "-"}`,
  ].join("\n");
}

// ---------- Step 1: turn the profile (and saved videos) into Google searches ----------

type QueryPlan = {
  queries: { query: string; category: "food" | "sight" | "activity" | "nightlife" | "coffee" | "shopping" }[];
  savedPlaces: { index: number; placeName: string }[];
};

async function planSearches(p: Preferences, saved: SavedLink[]): Promise<QueryPlan> {
  const savedText = saved.length
    ? saved
        .map(
          (s, i) =>
            `[${i}] ${s.video.platform} | user note: ${s.hint || "-"} | caption: ${(s.video.caption || "-").slice(0, 300)}`
        )
        .join("\n")
    : "none";

  const system = `You are a local trip-planning expert for Chicagoland (the City of Chicago and its suburbs).
You turn a traveller's profile into Google Maps search queries. Reply with JSON only, no prose.`;

  const user = `Traveller profile:
${profileText(p)}

Videos the traveller saved (TikTok/Instagram):
${savedText}

Return JSON exactly in this shape:
{
  "queries": [{"query": "string", "category": "food|sight|activity|nightlife|coffee|shopping"}],
  "savedPlaces": [{"index": 0, "placeName": "string"}]
}

Rules:
- Write ${Math.min(8, p.days * 2 + 2)} queries in the style people type into Google Maps, each naming a Chicago neighborhood or suburb, e.g. "best birria tacos Pilsen Chicago" or "kid friendly museum Hyde Park Chicago".
- At least ${Math.min(4, p.days + 1)} queries must be food, matching budget and dietary needs. Mix cuisines; Chicago classics are welcome if they fit the profile.
- Center the queries on the base area unless it says anywhere; keep each day's ideas reasonably close together.
- Never search for anything the traveller said to avoid.
- For each saved video, if the note or caption names a specific Chicagoland venue, add {"index", "placeName"}. Skip videos where no venue is clear. Do not guess.`;

  const parsed = await completeJson<QueryPlan>(system, user, 2000);
  return {
    queries: (parsed.queries || []).filter((q) => q && q.query).slice(0, 8),
    savedPlaces: (parsed.savedPlaces || []).filter((s) => s && s.placeName && saved[s.index]),
  };
}

// ---------- Step 2: build the itinerary from real Google results ----------

type RawPlan = {
  title: string;
  summary: string;
  days: DayPlan[];
  restaurants: Pick[];
  highlights: Pick[];
  notes: string[];
};

async function buildItinerary(p: Preferences, candidates: Place[]): Promise<RawPlan> {
  const list = candidates
    .map(
      (c) =>
        `${c.id} | ${c.name} | ${c.category || "-"} | ${c.type || "-"} | rating ${c.rating ?? "?"} (${c.ratingCount ?? 0}) | ${c.priceLevel || "-"} | ${c.address} | ${c.summary || ""}${c.fromSaves ? " | FROM TRAVELLER'S SAVED VIDEOS" : ""}${c.pick ? ` | OUR PICK: ${c.pick.note}` : ""}${c.videos.length ? " | HAS VIDEO" : ""}`
    )
    .join("\n");

  const stopsPerDay = p.pace === "relaxed" ? "3-4" : p.pace === "packed" ? "6-7" : "4-5";
  const today = new Date().toISOString().slice(0, 10);

  const system = `You are a Chicagoland trip planner. You build personalized itineraries using ONLY the places provided.
Reply with JSON only, no prose.`;

  const user = `Today's date: ${today}

Traveller profile:
${profileText(p)}

Candidate places from Google Maps (id | name | category | type | rating (count) | price | address | summary):
${list}

Return JSON exactly in this shape:
{
  "title": "short catchy trip title",
  "summary": "2 sentences on why this plan fits them",
  "days": [{"day": 1, "theme": "short theme", "stops": [{"time": "9:30 AM", "placeId": "id from list", "why": "1 sentence tied to their profile", "tip": "optional short practical tip"}]}],
  "restaurants": [{"placeId": "id", "why": "1 sentence"}],
  "highlights": [{"placeId": "id", "why": "1 sentence"}],
  "notes": ["2-4 short practical tips for this trip"]
}

Rules:
- Use only placeIds from the list. Never invent places, hours, prices or facts not given.
- ${p.days} day(s), ${stopsPerDay} stops per day. EVERY day must include a lunch stop and a dinner stop at food places (dinner around 5–8 PM), even on a relaxed pace; they count toward the stops.
- Group each day's stops by geography (use the addresses) so travel is short.
- Prefer well-reviewed places (higher rating with more reviews) but fit the profile first; respect dietary needs and budget, and avoid their dislikes.
- Include places marked FROM TRAVELLER'S SAVED VIDEOS whenever they reasonably fit.
- The traveller's own likes come first. If they named cuisines or kinds of places, the plan must include them.
- Places marked OUR PICK are our editors' recommendations. Use one only when it clearly fits the traveller's likes and that day's area, and at most 2 per day. Never let picks crowd out what the traveller asked for.
- When two places fit equally well, prefer the one marked HAS VIDEO.
- Don't repeat a place across days.
- Vary the food: no two meals in the whole trip should be the same cuisine unless the traveller asked for it, and don't use two locations of the same chain.
- Don't list two entries that are really the same spot or overlap (e.g. a park and the trail or riverwalk inside it, or a venue and a tour that runs from it). Pick one.
- "restaurants": the 4-6 best food picks for this person (can overlap with the days). "highlights": the 3-5 must-do non-food picks.
- "notes": general tips (getting around by CTA/Metra/car, booking ahead, seasonal weather). Don't state opening hours.`;

  return completeJson<RawPlan>(system, user, 8000);
}

// ---------- Route ----------

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!allow(ip)) {
    return NextResponse.json({ error: "You've made a lot of plans this hour. Please try again a little later." }, { status: 429 });
  }
  if (!process.env.GOOGLE_MAPS_API_KEY) {
    return NextResponse.json({ error: "Server setup: GOOGLE_MAPS_API_KEY is not set." }, { status: 500 });
  }
  const llmErr = llmConfigError();
  if (llmErr) return NextResponse.json({ error: `Server setup: ${llmErr}` }, { status: 500 });

  try {
    const prefs = clean(await req.json());

    // Saved links → embed refs (+ TikTok captions)
    const { links: saved, invalid, unsupported } = await parseSavedLinks(prefs.savedLinks);

    // 1. AI writes the searches
    const qp = await planSearches(prefs, saved);
    if (!qp.queries.length) throw new Error("Couldn't work out what to search for. Try adding a few interests.");

    // 2. Google Places, live
    const searchResults = await Promise.allSettled(qp.queries.map((q) => searchPlaces(q.query, 5, q.category)));
    const savedResults = await Promise.allSettled(qp.savedPlaces.map((s) => searchPlaces(`${s.placeName} Chicago IL`, 1)));
    // Our curated picks that fit this profile (data/picks.json), looked up live on Google
    const pickResults = await Promise.allSettled(choosePicks(prefs).map((p) => resolvePick(p)));

    const byId = new Map<string, Place>();
    for (const r of searchResults) {
      if (r.status === "fulfilled") for (const pl of r.value) if (!byId.has(pl.id)) byId.set(pl.id, pl);
    }
    for (const r of pickResults) {
      if (r.status !== "fulfilled" || !r.value) continue;
      const existing = byId.get(r.value.id);
      if (existing) existing.pick = r.value.pick;
      else byId.set(r.value.id, r.value);
    }
    const matchedSaved = new Set<number>();
    const matchedPlaceFor = new Map<number, { id: string; name: string; address: string }>();
    savedResults.forEach((r, i) => {
      if (r.status !== "fulfilled" || !r.value[0]) return;
      const pl = byId.get(r.value[0].id) || { ...r.value[0], category: "saved" };
      pl.fromSaves = true;
      const link = saved[qp.savedPlaces[i].index];
      if (!pl.videos.some((v) => v.embedUrl === link.video.embedUrl)) pl.videos.push(link.video);
      matchedSaved.add(qp.savedPlaces[i].index);
      matchedPlaceFor.set(qp.savedPlaces[i].index, { id: pl.id, name: pl.name, address: pl.address });
      byId.set(pl.id, pl);
    });

    // If most Google searches failed (quota, bad key, outage), say so instead of planning from scraps.
    const failed = searchResults.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    if (byId.size === 0 || failed.length > searchResults.length / 2) {
      const reason = failed[0] ? String(failed[0].reason?.message || failed[0].reason) : "Google returned no places for this profile.";
      console.error(`Google searches failed: ${failed.length}/${searchResults.length}. ${reason}`);
      throw new Error(
        /429|RESOURCE_EXHAUSTED|quota/i.test(reason)
          ? "Google Maps' daily limit has been reached, so we can't search places right now. Please try again later."
          : `Google Maps search failed: ${reason}`
      );
    }

    const candidates = [...byId.values()]
      .sort(
        (a, b) =>
          Number(!!b.fromSaves) - Number(!!a.fromSaves) ||
          Number(!!b.pick) - Number(!!a.pick) ||
          (b.ratingCount || 0) - (a.ratingCount || 0)
      )
      .slice(0, 45);

    // Attach our curated videos now, so the AI can see which places have one
    for (const pl of byId.values()) {
      for (const v of curatedFor(pl)) if (!pl.videos.some((x) => x.embedUrl === v.embedUrl)) pl.videos.push(v);
    }

    // Keep the pasted links for later review (npm run review-links). Never blocks the plan.
    const saving = saveSubmissions(saved.map((l, i) => toSubmission(l.video, l.hint, matchedPlaceFor.get(i))));

    // 3. AI builds the itinerary from the real results
    const raw = await buildItinerary(prefs, candidates);

    const valid = (id: string) => byId.has(id);
    const days = (raw.days || [])
      .map((d) => ({ ...d, stops: (d.stops || []).filter((s) => valid(s.placeId)) }))
      .filter((d) => d.stops.length);
    const restaurants = (raw.restaurants || []).filter((r) => valid(r.placeId));
    const highlights = (raw.highlights || []).filter((r) => valid(r.placeId));

    const usedIds = new Set<string>([
      ...days.flatMap((d) => d.stops.map((s) => s.placeId)),
      ...restaurants.map((r) => r.placeId),
      ...highlights.map((r) => r.placeId),
    ]);

    // 4. Videos for the places in the plan: curated list → user's own → web search
    const used = [...usedIds].map((id) => byId.get(id)!);
    for (const pl of used) {
      for (const v of curatedFor(pl)) if (!pl.videos.some((x) => x.embedUrl === v.embedUrl)) pl.videos.push(v);
    }
    const needWeb = used.filter((pl) => pl.videos.length < 2).slice(0, 10);
    const web = await Promise.allSettled(needWeb.map((pl) => webVideosFor(pl, 2 - pl.videos.length)));
    web.forEach((r, i) => {
      if (r.status === "fulfilled") {
        for (const v of r.value) if (!needWeb[i].videos.some((x) => x.embedUrl === v.embedUrl)) needWeb[i].videos.push(v);
      }
    });

    const places: Record<string, Place> = {};
    for (const pl of used) places[pl.id] = pl;

    // Saved-link places that matched on Google but didn't make the plan: show them separately.
    const savedNotInPlan = [...byId.values()].filter((pl) => pl.fromSaves && !usedIds.has(pl.id)).map((pl) => pl.id);
    for (const id of savedNotInPlan) places[id] = byId.get(id)!;

    const unmatchedLinks = [
      ...invalid,
      ...saved.filter((_, i) => !matchedSaved.has(i)).map((s) => s.video.url),
    ];

    const plan: Plan = {
      title: raw.title || "Your Chicagoland trip",
      summary: raw.summary || "",
      days,
      restaurants,
      highlights,
      notes: (raw.notes || []).slice(0, 5),
      places,
      unmatchedLinks,
      unsupportedLinks: unsupported,
      savedNotInPlan,
    };
    await saving;
    return NextResponse.json(plan);
  } catch (e) {
    console.error(e);
    const msg = e instanceof Error ? e.message : "Something went wrong.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
