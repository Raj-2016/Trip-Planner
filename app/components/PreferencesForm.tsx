"use client";

import { useEffect, useState } from "react";
import type { Preferences } from "@/lib/types";

const INTERESTS = [
  "Food & drink", "Architecture", "Art & museums", "Live music", "Comedy & theater",
  "Lakefront & parks", "Sports", "Shopping", "Nightlife", "History",
  "Family & kids", "Hidden gems", "Coffee & bakeries", "Breweries",
];
const DIETARY = ["Vegetarian", "Vegan", "Halal", "Kosher", "Gluten-free", "No pork", "No alcohol"];
const AREAS = [
  "Anywhere in Chicagoland",
  "Downtown / The Loop",
  "River North & Streeterville",
  "West Loop & Fulton Market",
  "Wicker Park, Bucktown & Logan Square",
  "Lincoln Park & Lakeview",
  "South Loop, Chinatown & Pilsen",
  "Hyde Park & South Side",
  "North Shore (Evanston, Wilmette, Highland Park)",
  "Northwest suburbs (Schaumburg, Arlington Heights, Vernon Hills)",
  "Western suburbs (Oak Park, Naperville, Hinsdale)",
];
const GROUPS = ["Solo", "Couple", "Family with kids", "Friends", "Business trip"];

const DEFAULTS: Preferences = {
  name: "",
  days: 2,
  area: AREAS[0],
  interests: ["Food & drink", "Architecture"],
  likes: "",
  dislikes: "",
  dietary: [],
  budget: "$$",
  pace: "balanced",
  group: "Couple",
  savedLinks: "",
};

const STORAGE_KEY = "chicagoland-planner-profile";

export default function PreferencesForm({ onSubmit }: { onSubmit: (p: Preferences) => void }) {
  const [p, setP] = useState<Preferences>(DEFAULTS);

  // Remember the profile on this device only.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setP({ ...DEFAULTS, ...JSON.parse(saved) });
    } catch {}
  }, []);

  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setP((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  function toggle(key: "interests" | "dietary", value: string) {
    const list = p[key];
    update(key, list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  }

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(p);
      }}
    >
      <div className="row">
        <div className="field">
          <label htmlFor="days">How many days?</label>
          <select id="days" value={p.days} onChange={(e) => update("days", Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((d) => (
              <option key={d} value={d}>
                {d} day{d > 1 ? "s" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="area">Where are you based?</label>
          <select id="area" value={p.area} onChange={(e) => update("area", e.target.value)}>
            {AREAS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="group">Who&apos;s going?</label>
          <select id="group" value={p.group} onChange={(e) => update("group", e.target.value)}>
            {GROUPS.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="field">
        <span className="label">What are you into?</span>
        <div className="chips">
          {INTERESTS.map((i) => (
            <button type="button" key={i} className="chip" aria-pressed={p.interests.includes(i)} onClick={() => toggle("interests", i)}>
              {i}
            </button>
          ))}
        </div>
      </div>

      <div className="row">
        <div className="field">
          <span className="label">Budget</span>
          <div className="chips">
            {(["$", "$$", "$$$", "$$$$"] as const).map((b) => (
              <button type="button" key={b} className="chip" aria-pressed={p.budget === b} onClick={() => update("budget", b)}>
                {b}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">Pace</span>
          <div className="chips">
            {(["relaxed", "balanced", "packed"] as const).map((v) => (
              <button type="button" key={v} className="chip" aria-pressed={p.pace === v} onClick={() => update("pace", v)}>
                {v[0].toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="field">
        <span className="label">Dietary needs</span>
        <div className="chips">
          {DIETARY.map((d) => (
            <button type="button" key={d} className="chip" aria-pressed={p.dietary.includes(d)} onClick={() => toggle("dietary", d)}>
              {d}
            </button>
          ))}
        </div>
      </div>

      <div className="row">
        <div className="field">
          <label htmlFor="likes">Things you love</label>
          <p className="hint">Cuisines, vibes, favorite places back home…</p>
          <textarea id="likes" value={p.likes} onChange={(e) => update("likes", e.target.value)} placeholder="Spicy food, rooftop bars, jazz, old bookstores" />
        </div>
        <div className="field">
          <label htmlFor="dislikes">Things to skip</label>
          <p className="hint">We&apos;ll keep these out of your plan.</p>
          <textarea id="dislikes" value={p.dislikes} onChange={(e) => update("dislikes", e.target.value)} placeholder="Long lines, chain restaurants, seafood" />
        </div>
      </div>

      <div className="field">
        <label htmlFor="links">Got saved TikToks or Reels about Chicago? (optional)</label>
        <p className="hint">
          Paste one link per line. If the video doesn&apos;t name the place, add it after a bar, e.g.{" "}
          <code>https://www.instagram.com/reel/ABC123/ | Au Cheval</code>. Links you share may be saved so we can
          feature great videos.
        </p>
        <textarea
          id="links"
          value={p.savedLinks}
          onChange={(e) => update("savedLinks", e.target.value)}
          placeholder={"https://www.tiktok.com/@creator/video/1234567890\nhttps://www.instagram.com/reel/ABC123/ | Place name"}
        />
      </div>

      <div className="actions">
        <button className="btn" type="submit">
          Build my trip
        </button>
        <span className="muted">Your profile is saved in this browser only.</span>
      </div>
    </form>
  );
}
