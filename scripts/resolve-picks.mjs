// Fills in Google place IDs for data/picks.json and flags closed, moved or unmatched places.
// Run:  npm run resolve-picks          (only picks without a placeId)
//       npm run resolve-picks -- --all (re-check every pick, e.g. weekly)
// Only place IDs are written back. Google allows storing place IDs; other Google data is never saved.
import { readFileSync, writeFileSync } from "node:fs";

const KEY = process.env.GOOGLE_MAPS_API_KEY;
if (!KEY) {
  console.error("GOOGLE_MAPS_API_KEY is missing. Run this from the project folder with .env.local present.");
  process.exit(1);
}

const FILE = new URL("../data/picks.json", import.meta.url);
const data = JSON.parse(readFileSync(FILE, "utf8"));
const all = process.argv.includes("--all");

const CHICAGOLAND = { rectangle: { low: { latitude: 41.45, longitude: -88.4 }, high: { latitude: 42.5, longitude: -87.5 } } };

// Pull "2323 N Milwaukee Ave" out of a query, if it has a street address.
export function streetOf(text) {
  const m = (text || "").match(
    /\b(\d{2,6})\s+(?:[NSEW]\.?\s+)?([A-Za-z0-9.' -]+?)\s+(St|Ave|Rd|Blvd|Dr|Pkwy|Ct|Pl|Ln|Way|Hwy|Market)\b/i
  );
  if (m) return { number: m[1], street: m[2].toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() };
  const b = (text || "").match(/\b(\d{2,6})\s+(?:[NSEW]\.?\s+)?Broadway\b/i);
  return b ? { number: b[1], street: "broadway" } : null;
}

// Same building number and the same street name?
export function sameStreet(want, address) {
  if (!want || !address) return false;
  const a = address.toLowerCase().replace(/[^a-z0-9]+/g, " ");
  return new RegExp(`\\b${want.number}\\b`).test(a) && a.includes(want.street.split(" ")[0]);
}

async function lookup(query) {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": KEY,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.businessStatus",
    },
    body: JSON.stringify({ textQuery: query, maxResultCount: 3, locationRestriction: CHICAGOLAND, languageCode: "en" }),
  });
  if (!res.ok) throw new Error(`Google ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).places || [];
}

const simplify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
let ok = 0;
const closed = [], missing = [], check = [], moved = [];

for (const p of data.picks) {
  if (p.placeId && !all) continue;
  try {
    const results = await lookup(p.query || `${p.name} Chicago IL`);
    if (!results.length) { missing.push(p.name); continue; }

    // Prefer the result at the street address we wrote down; otherwise Google's top result.
    const want = streetOf(p.query);
    const atAddress = want ? results.find((r) => sameStreet(want, r.formattedAddress)) : null;
    const g = atAddress || results[0];
    const gName = g.displayName?.text || "";

    if (g.businessStatus === "CLOSED_PERMANENTLY") { closed.push(`${p.name} (${g.formattedAddress})`); continue; }
    if (want && !atAddress) {
      moved.push(
        `${p.name}: we have "${want.number} ${want.street}", Google's best match is "${gName}", ${g.formattedAddress}. ` +
          `The original may have closed or moved: check it, then fix this pick's name and query.`
      );
    }
    if (p.placeId && p.placeId !== g.id) check.push(`${p.name}: Google now points to a different place ("${gName}", ${g.formattedAddress})`);
    const first = simplify(p.name).replace(/^the /, "").split(" ")[0];
    if (!simplify(gName).includes(first)) check.push(`${p.name}  →  Google matched "${gName}", ${g.formattedAddress}`);
    if (g.businessStatus === "CLOSED_TEMPORARILY") check.push(`${p.name}: Google says TEMPORARILY CLOSED`);

    p.placeId = g.id;
    ok++;
  } catch (e) {
    console.error(`${p.name}: ${e.message}`);
  }
}

data.updated = new Date().toISOString().slice(0, 10);
writeFileSync(FILE, JSON.stringify(data, null, 2) + "\n");

console.log(`\n✔ ${ok} picks matched and saved.`);
if (moved.length) console.log(`\n⚠ Address doesn't match (possibly closed or moved):\n  - ${moved.join("\n  - ")}`);
if (check.length) console.log(`\n⚠ Double-check these matches:\n  - ${check.join("\n  - ")}`);
if (closed.length) console.log(`\n✖ Permanently closed (remove these from picks.json):\n  - ${closed.join("\n  - ")}`);
if (missing.length) console.log(`\n? Not found on Google (fix the "query"):\n  - ${missing.join("\n  - ")}`);
if (!moved.length && !check.length && !closed.length && !missing.length) console.log("\nAll picks look good.");
