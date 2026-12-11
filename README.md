# Chicagoland Trip Planner: MVP Setup Guide

A visitor enters their preferences and gets a day-by-day Chicagoland itinerary, the top restaurants for their profile, and must-do highlights. Each place shows its live Google rating, a photo and a Maps link, along with the TikToks and Instagram Reels about it in the platforms' official players.

This guide assumes you're starting with **no accounts or API keys**. Plan on 1–2 hours to work through it the first time.

---

## 1. How it works

```
Visitor fills in the form (days, area, interests, likes/dislikes, diet, budget, pace, saved links)
        │
        ▼
/api/plan  (runs on Vercel)
  1. Saved links → TikTok/IG embed URLs (+ TikTok captions via TikTok's public oEmbed)
  2. AI call #1  → writes 4–8 Google-Maps-style searches + picks out venues named in saved videos
  3. Google Places API (New) → live results, limited to the Chicagoland area
  4. AI call #2  → builds the itinerary using ONLY those real places (it can't invent venues)
  5. Videos for each place in the plan:
        curated list (data/videos.json) → visitor's own links → Brave web search (optional)
        │
        ▼
Results page: Day tabs · Top restaurants · Highlights · photos · ratings · ▶ videos
```

**Built to stay within the platforms' rules:**
- Google content is fetched live for each request and **never stored**. Google's terms only allow caching place IDs.
- Videos are **never downloaded**. The app stores only the link and shows the platform's own embedded player, so the creator keeps the credit.
- Nothing is scraped. Discovery uses your own curation, links visitors paste, and a search API.

---

## 2. Create the accounts and keys

### Where to get each key (quick reference)

| What | Needed? | Sign up | Where the key is | Goes in setting |
|---|---|---|---|---|
| GitHub | Required | https://github.com/signup | (no key, holds your code) | none |
| Vercel | Required | https://vercel.com/signup | (no key, hosts the app) | none |
| Google Places API (New) | Required | https://console.cloud.google.com | https://console.cloud.google.com/apis/credentials | `GOOGLE_MAPS_API_KEY` |
| Claude (Anthropic) | Required (or OpenAI) | https://platform.claude.com | https://platform.claude.com/settings/keys | `ANTHROPIC_API_KEY` |
| OpenAI | Alternative to Claude | https://platform.openai.com/signup | https://platform.openai.com/api-keys | `OPENAI_API_KEY` |
| Brave Search API | Optional | https://brave.com/search/api/ | https://api-dashboard.search.brave.com/app/keys | `BRAVE_SEARCH_API_KEY` |

**Other useful pages**
- Turn on Places API (New): https://console.cloud.google.com/apis/library/places.googleapis.com
- Google billing and budgets: https://console.cloud.google.com/billing
- Google Maps pricing: https://developers.google.com/maps/billing-and-pricing/pricing
- Google attribution and logo rules: https://developers.google.com/maps/documentation/places/web-service/policies
- Claude credits: https://platform.claude.com/settings/billing
- Node.js download: https://nodejs.org

> **Keep keys secret.** Paste them only into `.env.local` on your computer and into Vercel's Environment Variables. Never put them in the code, in GitHub, or in a chat or email. If a key leaks, delete it in that provider's dashboard and create a new one.

### a) GitHub (free): holds the code
Sign up at https://github.com/signup if you don't already have an account.

### b) Vercel: hosts the app
Sign up at https://vercel.com/signup with your GitHub account.
> **Plan note:** Vercel's free Hobby plan is meant for personal, non-commercial projects. Hobby is fine for testing, but move to **Pro** before you launch this as a QuantamAI service.

### c) Google Maps Platform (required)
1. Go to https://console.cloud.google.com, sign in with a Google account, and create a project (project picker at the top → **New project**), e.g. `chicagoland-planner`.
2. **Billing → link a billing account** (https://console.cloud.google.com/billing). Places won't work without one.
3. Open https://console.cloud.google.com/apis/library/places.googleapis.com and click **Enable**. Make sure it says **Places API (New)**, not the legacy Places API.
4. Open https://console.cloud.google.com/apis/credentials and choose **Create credentials → API key**.
5. Click the key, then under **API restrictions** choose *Restrict key* and tick only **Places API (New)**. Save.
6. **Protect your wallet:**
   - **Billing → Budgets & alerts:** add a budget (e.g. $50/month) with email alerts at 50% / 90% / 100%.
   - **APIs & Services → Places API (New) → Quotas:** lower the requests-per-day cap (e.g. 1,000/day) while testing.
7. Copy the key. This is `GOOGLE_MAPS_API_KEY`.

**Cost per plan:** about 4–8 Text Search calls (plus 1 per matched saved link) and up to ~20 photo loads. The app requests ratings, website and summary fields, which bill at Google's higher Text Search tier, and photos are billed separately. Check current prices on Google's Maps Platform pricing page and watch the Billing report during your first week.

### d) AI model: pick one (you can switch later)
**Claude (default):**
1. Go to https://platform.claude.com (the Claude Console), sign up, and add a few dollars of credit at https://platform.claude.com/settings/billing.
2. Open https://platform.claude.com/settings/keys and click **Create key**. The key starts with `sk-ant-` and is shown **only once**, so copy it right away. This is `ANTHROPIC_API_KEY`.
3. Leave `LLM_PROVIDER=anthropic`. `ANTHROPIC_MODEL` defaults to `claude-sonnet-5-5`.

**OpenAI (alternative):**
1. Go to https://platform.openai.com, add billing, then create a key at https://platform.openai.com/api-keys. This is `OPENAI_API_KEY`.
2. Set `LLM_PROVIDER=openai` and set `OPENAI_MODEL` to a current chat model from OpenAI's model list.

Each plan makes **2 AI calls**.

### e) Brave Search API (optional): automatic video discovery
1. Go to https://brave.com/search/api/ and sign up for the API dashboard. This is a separate account from the Brave browser, so confirm your email before going on.
2. Choose a **Search** plan. Plans for AI-grounding products are different, so check that the plan includes the Web Search endpoint.
3. Open https://api-dashboard.search.brave.com/app/keys and click **Add API Key**. This is `BRAVE_SEARCH_API_KEY`.

For each place in the plan that has fewer than 2 videos, the app searches for public TikTok and Instagram links that mention it (up to 10 searches per plan). Leave the key blank to skip this.
> Web results are hit-or-miss. A video can mention a place without being *about* it. Curated videos are always the most reliable.

### f) Meta / Instagram: not needed for the MVP
Reels display with Instagram's standard `/embed/` player, which doesn't need a key. Later, if you want Instagram metadata through the official oEmbed API, that requires a Meta developer app and **App Review**.

---

## 3. Run it on your computer

You need **Node.js 20.9 or newer** (download the LTS version from https://nodejs.org).

```bash
cd chicagoland-trip-planner
npm install
cp .env.example .env.local     # on Windows: copy .env.example .env.local
# open .env.local and paste your keys
npm run dev
```

Open http://localhost:3000, fill in the form, and click **Build my trip**. A plan takes about 15–30 seconds.

---

## 4. Add curated videos (your best source)

Open `data/videos.json` and add entries:

```json
{
  "videos": [
    { "placeName": "Exact Name As On Google Maps", "url": "https://www.tiktok.com/@creator/video/1234567890123456789" },
    { "placeName": "Another Place", "url": "https://www.instagram.com/reel/AbCdEf123/" }
  ]
}
```

- `placeName` is matched to the Google Maps name, ignoring case and punctuation.
- Use full TikTok links (`/@user/video/<number>`). Short `vm.tiktok.com` links work in the visitor form but not in this file.
- Start with 30–50 well-known spots and the best creators' videos. Redeploy after editing (push to GitHub and Vercel rebuilds automatically).

### Curated picks (`data/picks.json`)

About 50 Chicagoland spots we recommend, each with our own one-line note, tags that match the form's interests, a price level and any dietary fit. When someone builds a trip, the app picks up to 9 that match their profile, looks them up live on Google, and marks them **★ Our pick** with our note.

**First time (and after adding picks):** with the app stopped, run

```bash
npm run resolve-picks
```

This saves each place's Google place ID (allowed by Google's terms), then lists any matches to double-check and any places Google reports as permanently closed.

**Weekly routine (about 15 minutes):**
1. Read the week's new-restaurant lists (The Infatuation, Eater Chicago, Chicago Tribune and so on) **as a human**. Don't copy their text.
2. Add 2–5 new places to `data/picks.json` with your own note. To link a review, add it to `reviewLinks`, e.g. `{"label": "The Infatuation review", "url": "https://..."}`.
3. Run `npm run resolve-picks -- --all` to fill in new IDs and catch closures.
4. Push to GitHub and Vercel redeploys.

> Never paste review text from other sites into this file. Linking to them is fine; copying isn't.

### Links visitors paste (review queue)

Every TikTok or Instagram link a visitor pastes is saved for review, along with the post's public caption, the place name they typed and the Chicagoland place we matched. Nothing else about the visitor is saved.

- **On your computer:** saved to `data/submissions.json` (kept out of GitHub).
- **On Vercel:** saved to Upstash Redis once you connect it (see the deploy section). Without it, links aren't kept.

**To review**, run:

```bash
npm run review-links
```

For each link it shows the platform, creator, caption, what the visitor said it was and the matched place. Open the link, watch it, then press:
- **A** to add it to `data/videos.json`. It suggests the matched place name; press Enter to accept it or type another. You can add a short description in your own words.
- **R** to reject it. It's remembered in `data/rejected-links.json` and won't come back.
- **S** to skip it for now, or **Q** to stop. Skipped links stay in the queue.

When `.env.local` has the Upstash keys, the script reviews the **live site's** queue instead of the local file.

---

## 5. Deploy to Vercel

1. **Put the code on GitHub:**
   ```bash
   cd chicagoland-trip-planner
   git init && git add . && git commit -m "Chicagoland trip planner MVP"
   # create an empty private repo on github.com, then:
   git remote add origin https://github.com/<you>/chicagoland-trip-planner.git
   git branch -M main && git push -u origin main
   ```
   `.env.local` is in `.gitignore`, so your keys never go to GitHub.
2. In **Vercel → Add New → Project**, import the repo. Vercel detects Next.js automatically.
3. Under **Environment Variables**, add every key from your `.env.local` (`GOOGLE_MAPS_API_KEY`, `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, etc.).
4. Click **Deploy**. You'll get a URL like `chicagoland-trip-planner.vercel.app`.
5. **Keep pasted links (recommended):** in your Vercel project, open **Storage → Marketplace → Upstash (Redis)**, create a database and connect it to the project. Vercel adds the keys automatically. Copy the same two keys into your `.env.local` if you want `npm run review-links` to review the live queue.
6. **Custom domain (optional):** in Vercel go to **Settings → Domains** and add `trips.quantamai.us`. In Hostinger DNS, add the CNAME record Vercel shows you (usually `cname.vercel-dns.com`).

If plans time out on Vercel, check your plan's function duration limit. The plan route asks for up to 60 seconds.

---

## 6. Before you share it publicly: checklist

- [ ] **Google attribution.** When Google data appears without a Google map, Google requires its logo. Download the official "Google Maps" attribution logo from Google's Places API policies page and add it to the footer and results page, replacing the text credit.
- [ ] **Terms of Use and Privacy Policy.** Templates are at `/terms` and `/privacy`. They already reference Google's terms and privacy policy, as Google requires. Have them reviewed.
- [ ] **Budget alerts and quota caps** are set in Google Cloud and in your AI provider console.
- [ ] **Rate limit.** `RATE_LIMIT_PER_HOUR` (default 10 per visitor) is an in-memory speed bump. For real traffic, replace `lib/ratelimit.ts` with a shared store such as Upstash Redis (https://upstash.com), which Vercel offers as an integration.
- [ ] **Test on a phone.** The embedded videos are vertical and scroll sideways.
- [ ] Run 10–20 test profiles (family with kids, vegan, nightlife, suburbs) and check the places make sense.

---

## 7. Project map

```
app/
  page.tsx                  Home: form → loading → results
  components/
    PreferencesForm.tsx     Profile form (saved in the visitor's browser only)
    Results.tsx             Day tabs, restaurants, highlights, place cards
    VideoEmbed.tsx          TikTok / Instagram official players
  api/plan/route.ts         The engine: AI → Google Places → AI → videos
  api/photo/route.ts        Photo proxy (keeps your Google key private)
  terms/, privacy/          Policy pages
lib/
  llm.ts                    Swappable AI (Anthropic / OpenAI)
  places.ts                 Google Places (New) Text Search, Chicagoland only
  videos.ts                 Link parsing, curated matching, Brave search
  ratelimit.ts, json.ts, types.ts
data/videos.json            Your curated video list
.env.example                Every setting, documented
```

**Common tweaks**
- *Change the area:* edit the rectangle in `lib/places.ts` and the area list in `PreferencesForm.tsx`.
- *Change the tone or rules of the plan:* edit the two prompts in `app/api/plan/route.ts`.
- *Switch AI provider:* change `LLM_PROVIDER` in Vercel and redeploy.

---

## 8. Roadmap after the MVP

1. **Shareable plans.** Save a plan as place IDs plus the AI's text (place IDs may be stored) and re-fetch Google details when the link is opened.
2. **Map view.** Show each day's stops on a Google Map.
3. **Accounts.** Saved profiles and trip history.
4. **Curation tooling.** A simple admin page to add videos without editing JSON.
5. **More cities.** Swap the area rectangle and curated list per city.
6. **Revenue.** Booking links through official affiliate programs, or a white-label version for hotels, tourism boards and travel agents.

*Not legal advice: platform terms change, so re-check Google's, TikTok's and Instagram's terms before launch.*
