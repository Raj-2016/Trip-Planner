import curatedFile from "@/data/videos.json";
import type { Place, VideoRef, VideoSource } from "./types";

/**
 * Videos are never downloaded or stored. We only keep the public URL and render
 * the platform's official embed player, so the video stays hosted by TikTok/Instagram
 * and the creator keeps the credit.
 */

type CuratedEntry = { placeName?: string; placeId?: string; url: string; author?: string; caption?: string };
const CURATED: CuratedEntry[] = ((curatedFile as { videos?: CuratedEntry[] }).videos || []).filter((v) => v && v.url);

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Turn a TikTok / Instagram URL into an embeddable player URL, or null if unsupported. */
export function toVideoRef(url: string, source: VideoSource, extra?: Partial<VideoRef>): VideoRef | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");

  if (host.endsWith("tiktok.com")) {
    const photo = u.pathname.match(/\/photo\/(\d+)/);
    if (photo) {
      return {
        platform: "tiktok",
        url: `https://www.tiktok.com${u.pathname.split("?")[0]}`,
        embedUrl: `tiktok-photo:${photo[1]}`,
        format: "photos",
        source,
        ...extra,
      };
    }
    const m = u.pathname.match(/\/video\/(\d+)/);
    if (!m) return null;
    return {
      platform: "tiktok",
      url: `https://www.tiktok.com${u.pathname.split("?")[0]}`,
      embedUrl: `https://www.tiktok.com/player/v1/${m[1]}?description=1&rel=0`,
      source,
      ...extra,
    };
  }

  if (host === "instagram.com") {
    if (u.pathname.startsWith("/share/")) return null; // unexpanded share link: its code isn't a post ID
    const m = u.pathname.match(/\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
    if (!m) return null;
    const kind = m[1] === "reels" ? "reel" : m[1];
    return {
      platform: "instagram",
      url: `https://www.instagram.com/${kind}/${m[2]}/`,
      embedUrl: `https://www.instagram.com/${kind}/${m[2]}/embed/`,
      source,
      ...extra,
    };
  }

  return null;
}

/** Short TikTok links (vm.tiktok.com / vt.tiktok.com / tiktok.com/t/...) redirect to the full video URL. */
/**
 * Expands share links so we can embed them:
 *   TikTok:    vm.tiktok.com/…, vt.tiktok.com/…, tiktok.com/t/…
 *   Instagram: instagram.com/share/reel/… (and /share/p/…)
 * SECURITY: only these exact TikTok/Instagram hosts are ever fetched. Never follow
 * an arbitrary user-supplied URL from the server.
 */
const TIKTOK_SHORT_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com"]);
const TIKTOK_HOSTS = new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com"]);
const INSTAGRAM_HOSTS = new Set(["instagram.com", "www.instagram.com", "m.instagram.com"]);

async function resolveShortLink(url: string): Promise<string> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return url;
  const host = u.hostname.toLowerCase();
  const isTikTokShort = TIKTOK_SHORT_HOSTS.has(host) || (TIKTOK_HOSTS.has(host) && u.pathname.startsWith("/t/"));
  const isInstagramShare = INSTAGRAM_HOSTS.has(host) && u.pathname.startsWith("/share/");
  if (!isTikTokShort && !isInstagramShare) return url;
  try {
    const res = await fetch(`https://${host}${u.pathname}`, {
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    const final = new URL(res.url || url);
    // Instagram may bounce to its login page with the real post in ?next=/reel/ABC/
    const next = final.searchParams.get("next");
    if (INSTAGRAM_HOSTS.has(final.hostname) && next && next.startsWith("/")) {
      return `https://www.instagram.com${next}`;
    }
    return final.toString();
  } catch {
    return url;
  }
}

/** TikTok's public oEmbed endpoint gives us the caption and creator for a video (no key needed). */
async function tiktokCaption(url: string): Promise<{ caption?: string; author?: string }> {
  try {
    const res = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`, { cache: "no-store" });
    if (!res.ok) return {};
    const d = (await res.json()) as { title?: string; author_name?: string };
    return { caption: d.title, author: d.author_name };
  } catch {
    return {};
  }
}

export type SavedLink = { video: VideoRef; hint?: string };

/**
 * Users paste one link per line, optionally followed by "| place name",
 * e.g. https://www.instagram.com/reel/ABC123/ | Au Cheval
 */
function isSupportedHost(url: string): boolean {
  try {
    const h = new URL(url.trim()).hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
    return h === "instagram.com" || h === "tiktok.com" || h.endsWith(".tiktok.com");
  } catch {
    return false;
  }
}

export async function parseSavedLinks(
  raw: string,
  max = 10
): Promise<{ links: SavedLink[]; invalid: string[]; unsupported: string[] }> {
  const lines = (raw || "")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, max);

  const invalid: string[] = [];
  const unsupported: string[] = [];
  const links = await Promise.all(
    lines.map(async (line) => {
      const [urlPart, ...rest] = line.split("|");
      const hint = rest.join("|").trim() || undefined;
      if (!isSupportedHost(urlPart)) {
        unsupported.push(urlPart.trim());
        return null;
      }
      const resolved = await resolveShortLink(urlPart.trim());
      const ref = toVideoRef(resolved, "yours");
      if (!ref) {
        invalid.push(urlPart.trim());
        return null;
      }
      if (ref.platform === "tiktok") Object.assign(ref, await tiktokCaption(ref.url));
      return { video: ref, hint } as SavedLink;
    })
  );
  return { links: links.filter((l): l is SavedLink => l !== null), invalid, unsupported };
}

/** "Monteverde" matches Google's "Monteverde Restaurant & Pastificio", but "Ann" doesn't match "Annette's". */
function sameName(a: string, b: string): boolean {
  const x = normalize(a).replace(/^the /, "");
  const y = normalize(b).replace(/^the /, "");
  return x === y || y.startsWith(x + " ") || x.startsWith(y + " ");
}

export function curatedFor(place: Place): VideoRef[] {
  return CURATED.filter((v) => (v.placeId && v.placeId === place.id) || (v.placeName && sameName(v.placeName, place.name)))
    .map((v) => toVideoRef(v.url, "curated", { author: v.author, caption: v.caption }))
    .filter((v): v is VideoRef => v !== null);
}

/** Optional: find public TikTok / Instagram links about a place with the Brave Search API. */
export async function webVideosFor(place: Place, max = 2): Promise<VideoRef[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) return [];
  const q = `"${place.name}" Chicago (site:tiktok.com OR site:instagram.com)`;
  try {
    const res = await fetch(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=10&safesearch=moderate`,
      { headers: { accept: "application/json", "X-Subscription-Token": key }, cache: "no-store" }
    );
    if (!res.ok) return [];
    const d = (await res.json()) as { web?: { results?: { url: string; title?: string }[] } };
    const out: VideoRef[] = [];
    for (const r of d.web?.results || []) {
      const ref = toVideoRef(r.url, "web", { caption: r.title });
      if (ref && !out.some((o) => o.embedUrl === ref.embedUrl)) out.push(ref);
      if (out.length >= max) break;
    }
    return out;
  } catch {
    return [];
  }
}
