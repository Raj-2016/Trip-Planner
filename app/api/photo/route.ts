import { NextRequest } from "next/server";

export const runtime = "nodejs";

/** Proxies Google place photos so the API key never reaches the browser. */
export async function GET(req: NextRequest) {
  const name = req.nextUrl.searchParams.get("name") || "";
  const w = Math.min(1200, Math.max(100, Number(req.nextUrl.searchParams.get("w")) || 600));
  if (!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(name) || !process.env.GOOGLE_MAPS_API_KEY) {
    return new Response("Bad request", { status: 400 });
  }
  const res = await fetch(
    `https://places.googleapis.com/v1/${name}/media?maxWidthPx=${w}&key=${process.env.GOOGLE_MAPS_API_KEY}`,
    { redirect: "follow", cache: "no-store" }
  );
  if (!res.ok || !res.body) return new Response("Photo unavailable", { status: 404 });
  return new Response(res.body, {
    headers: {
      "content-type": res.headers.get("content-type") || "image/jpeg",
      "cache-control": "private, max-age=3600",
    },
  });
}
