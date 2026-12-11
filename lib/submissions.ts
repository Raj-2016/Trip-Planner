import { promises as fs } from "node:fs";
import path from "node:path";
import curatedFile from "@/data/videos.json";
import type { VideoRef } from "./types";

/**
 * Saves the TikTok / Instagram links visitors paste, so we can review them later
 * (npm run review-links) and add the good ones to data/videos.json.
 *
 * Where they go:
 *  - Upstash Redis, when UPSTASH_REDIS_REST_URL/_TOKEN (or Vercel's KV_REST_API_URL/_TOKEN) are set
 *  - otherwise data/submissions.json, when running on your own computer
 *  - otherwise (on Vercel with no Upstash) nothing is saved
 *
 * Only the link and what we learned about it are kept. No profile, name, IP or other visitor data.
 */

export type Submission = {
  url: string;
  platform: "tiktok" | "instagram";
  format: "video" | "photos";
  author?: string;
  caption?: string;
  hint?: string; // the place name the visitor typed after "|"
  matchedPlace?: { id: string; name: string; address: string };
  submittedAt: string;
};

const LIST_KEY = "submissions";
const LOCAL_FILE = path.join(process.cwd(), "data", "submissions.json");
const KNOWN = new Set(((curatedFile as { videos?: { url: string }[] }).videos || []).map((v) => v.url));

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

export function toSubmission(
  video: VideoRef,
  hint: string | undefined,
  matched?: { id: string; name: string; address: string }
): Submission {
  return {
    url: video.url,
    platform: video.platform,
    format: video.format === "photos" ? "photos" : "video",
    author: video.author,
    caption: video.caption ? video.caption.slice(0, 500) : undefined,
    hint: hint ? hint.slice(0, 120) : undefined,
    matchedPlace: matched,
    submittedAt: new Date().toISOString(),
  };
}

/** Never throws: saving links must never break a visitor's trip plan. */
export async function saveSubmissions(items: Submission[]): Promise<void> {
  const fresh = items.filter((s) => !KNOWN.has(s.url));
  if (!fresh.length) return;
  try {
    const redis = redisConfig();
    if (redis) {
      const res = await fetch(`${redis.url}/pipeline`, {
        method: "POST",
        headers: { authorization: `Bearer ${redis.token}`, "content-type": "application/json" },
        body: JSON.stringify(fresh.map((s) => ["RPUSH", LIST_KEY, JSON.stringify(s)])),
        signal: AbortSignal.timeout(4000),
        cache: "no-store",
      });
      if (!res.ok) console.warn("Saving links to Upstash failed:", res.status, await res.text());
      return;
    }
    if (process.env.VERCEL) {
      console.warn("Pasted links were not saved: add Upstash Redis to this Vercel project to keep them.");
      return;
    }
    let existing: Submission[] = [];
    try {
      existing = JSON.parse(await fs.readFile(LOCAL_FILE, "utf8"));
    } catch {
      existing = [];
    }
    const seen = new Set(existing.map((s) => s.url));
    const merged = [...existing, ...fresh.filter((s) => !seen.has(s.url))];
    await fs.writeFile(LOCAL_FILE, JSON.stringify(merged, null, 2) + "\n");
  } catch (e) {
    console.warn("Saving pasted links failed:", e);
  }
}
