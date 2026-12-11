// Review the TikTok / Instagram links visitors pasted, and add the good ones to data/videos.json.
// Run:  npm run review-links
// Reads from Upstash when UPSTASH_REDIS_REST_URL/_TOKEN (or KV_REST_API_URL/_TOKEN) are in .env.local,
// otherwise from data/submissions.json.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const DATA = new URL("../data/", import.meta.url);
const VIDEOS = new URL("videos.json", DATA);
const LOCAL = new URL("submissions.json", DATA);
const REJECTED = new URL("rejected-links.json", DATA);
const KEY = "submissions";

const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback);
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + "\n");

const redisUrl = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").replace(/\/$/, "");
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const remote = Boolean(redisUrl && redisToken);

async function redis(commands) {
  const res = await fetch(`${redisUrl}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${redisToken}`, "content-type": "application/json" },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`Upstash ${res.status}: ${await res.text()}`);
  return res.json();
}

async function loadQueue() {
  if (!remote) return readJson(LOCAL, []);
  const [{ result }] = await redis([["LRANGE", KEY, "0", "-1"]]);
  return (result || []).map((s) => JSON.parse(s));
}

async function saveQueue(items) {
  if (!remote) return writeJson(LOCAL, items);
  const cmds = [["DEL", KEY]];
  if (items.length) cmds.push(["RPUSH", KEY, ...items.map((s) => JSON.stringify(s))]);
  await redis(cmds);
}

const videosFile = readJson(VIDEOS, { videos: [] });
const known = new Set(videosFile.videos.map((v) => v.url));
const rejected = new Set(readJson(REJECTED, []));

let queue = await loadQueue();
const before = queue.length;
queue = queue.filter((s, i, all) => !known.has(s.url) && !rejected.has(s.url) && all.findIndex((x) => x.url === s.url) === i);

console.log(`\nSource: ${remote ? "Upstash (live site)" : "data/submissions.json (local)"}`);
console.log(`${queue.length} link(s) to review${before > queue.length ? ` (${before - queue.length} already added or rejected, removed)` : ""}.\n`);
if (!queue.length) {
  await saveQueue(queue);
  process.exit(0);
}

// Line-by-line prompt that works both when typing and when answers are piped in.
const rl = createInterface({ input, output });
const pending = [];
let waiter = null;
let closed = false;
rl.on("line", (line) => (waiter ? (waiter(line), (waiter = null)) : pending.push(line)));
rl.on("close", () => {
  closed = true;
  if (waiter) waiter("q");
});
function ask(question) {
  output.write(question);
  if (pending.length) return Promise.resolve(pending.shift());
  if (closed) return Promise.resolve("q");
  return new Promise((resolve) => (waiter = resolve));
}
const keep = [];
let added = 0, dropped = 0;

for (let i = 0; i < queue.length; i++) {
  const s = queue[i];
  console.log("─".repeat(70));
  console.log(`${i + 1}/${queue.length}  ${s.platform === "tiktok" ? "TikTok" : "Instagram"} ${s.format === "photos" ? "photo slideshow" : "video"}${s.author ? ` by ${s.author}` : ""}`);
  console.log(`Link:     ${s.url}`);
  if (s.caption) console.log(`Caption:  ${s.caption.replace(/\s+/g, " ").slice(0, 220)}`);
  if (s.hint) console.log(`Visitor said it's: ${s.hint}`);
  console.log(s.matchedPlace ? `Matched:  ${s.matchedPlace.name}, ${s.matchedPlace.address}` : "Matched:  (no Chicagoland place found)");
  console.log("Open the link to watch it before deciding.");

  const answer = (await ask("[A]dd  [R]eject  [S]kip for now  [Q]uit > ")).trim().toLowerCase();
  if (answer === "q") { keep.push(...queue.slice(i)); break; }
  if (answer === "r") { rejected.add(s.url); dropped++; continue; }
  if (answer !== "a") { keep.push(s); continue; }

  const defaultName = s.matchedPlace?.name || s.hint || "";
  const name = (await ask(`Place name as on Google Maps [${defaultName}]: `)).trim() || defaultName;
  if (!name) { console.log("No place name, so skipped."); keep.push(s); continue; }
  const note = (await ask("Short description in your own words (optional, for photo slideshows): ")).trim();

  const entry = { placeName: name, url: s.url };
  if (s.matchedPlace && name === s.matchedPlace.name) entry.placeId = s.matchedPlace.id;
  if (s.author) entry.author = s.author;
  if (note) entry.caption = note;
  videosFile.videos.push(entry);
  known.add(s.url);
  added++;
  console.log(`✔ Added to videos.json for "${name}".`);
}
rl.close();

writeJson(VIDEOS, videosFile);
writeJson(REJECTED, [...rejected]);
await saveQueue(keep);
console.log(`\nDone: ${added} added, ${dropped} rejected, ${keep.length} left for later.`);
if (added) console.log("Push to GitHub (or restart locally) so the site picks up the new videos.");
