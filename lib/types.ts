export type Budget = "$" | "$$" | "$$$" | "$$$$";
export type Pace = "relaxed" | "balanced" | "packed";

export type Preferences = {
  name?: string;
  days: number;
  area: string;
  interests: string[];
  likes: string;
  dislikes: string;
  dietary: string[];
  budget: Budget;
  pace: Pace;
  group: string;
  savedLinks: string;
};

export type VideoSource = "curated" | "yours" | "web";

export type VideoRef = {
  platform: "tiktok" | "instagram";
  url: string;
  embedUrl: string;
  source: VideoSource;
  caption?: string;
  author?: string;
  /** "photos" = TikTok photo slideshow: shown as a link card, since TikTok's player only plays videos */
  format?: "video" | "photos";
};

export type PhotoRef = {
  name: string;
  attributions: { displayName: string; uri?: string }[];
};

export type Place = {
  id: string;
  name: string;
  address: string;
  rating?: number;
  ratingCount?: number;
  priceLevel?: string;
  type?: string;
  mapsUrl?: string;
  website?: string;
  summary?: string;
  photo?: PhotoRef;
  category?: string;
  fromSaves?: boolean;
  pick?: { note: string; reviewLinks: { label: string; url: string }[] };
  videos: VideoRef[];
};

export type Stop = { time: string; placeId: string; why: string; tip?: string };

export type DayPlan = { day: number; theme: string; stops: Stop[] };

export type Pick = { placeId: string; why: string };

export type Plan = {
  title: string;
  summary: string;
  days: DayPlan[];
  restaurants: Pick[];
  highlights: Pick[];
  notes: string[];
  places: Record<string, Place>;
  unmatchedLinks: string[];
  /** links from sites we don't support (YouTube, Yelp, …) */
  unsupportedLinks: string[];
  /** place IDs from the traveller's saved links that matched but didn't fit this plan */
  savedNotInPlan: string[];
};
