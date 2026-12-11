"use client";

import { useState } from "react";
import type { Place, Plan } from "@/lib/types";
import VideoEmbed from "./VideoEmbed";

function PlaceCard({ place, why, tip }: { place: Place; why?: string; tip?: string }) {
  const [showVideos, setShowVideos] = useState(false);
  const photoCredit = place.photo?.attributions[0];

  return (
    <article className="card">
      {place.photo && (
        <div className="card-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/photo?name=${encodeURIComponent(place.photo.name)}&w=640`} alt={place.name} loading="lazy" />
          {photoCredit && (
            <span className="credit">
              Photo:{" "}
              {photoCredit.uri ? (
                <a href={photoCredit.uri} target="_blank" rel="noopener noreferrer">
                  {photoCredit.displayName}
                </a>
              ) : (
                photoCredit.displayName
              )}
            </span>
          )}
        </div>
      )}
      <div className="card-body">
        <h3>{place.name}</h3>
        <div className="meta">
          {place.rating !== undefined && (
            <span className="rating">
              <span className="star">★</span> {place.rating.toFixed(1)}
              <span className="muted"> ({(place.ratingCount || 0).toLocaleString()} Google reviews)</span>
            </span>
          )}
          {place.priceLevel && <span>{place.priceLevel}</span>}
          {place.type && <span>{place.type}</span>}
          {place.fromSaves && <span className="badge saved">From your saves</span>}
          {place.pick && <span className="badge pick">★ Our pick</span>}
        </div>
        <p className="addr">{place.address}</p>
        {why && <p className="why">{why}</p>}
        {tip && <p className="tip">💡 {tip}</p>}
        {place.pick && <p className="pick-note">Our take: {place.pick.note}</p>}
        <div className="links">
          {place.mapsUrl && (
            <a href={place.mapsUrl} target="_blank" rel="noopener noreferrer">
              Reviews &amp; directions on Google Maps
            </a>
          )}
          {place.pick?.reviewLinks.map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">
              {l.label}
            </a>
          ))}
          {place.website && (
            <a href={place.website} target="_blank" rel="noopener noreferrer">
              Website
            </a>
          )}
        </div>
        {place.videos.length > 0 && (
          <>
            <button className="videos-toggle" onClick={() => setShowVideos((s) => !s)} aria-expanded={showVideos}>
              {showVideos ? "Hide videos" : `▶ Watch ${place.videos.length} video${place.videos.length > 1 ? "s" : ""}`}
            </button>
            {showVideos && (
              <div className="videos">
                {place.videos.map((v) => (
                  <VideoEmbed key={v.embedUrl} v={v} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </article>
  );
}

export default function Results({ plan, onReset }: { plan: Plan; onReset: () => void }) {
  const tabs = [
    ...plan.days.map((d) => ({ key: `day-${d.day}`, label: `Day ${d.day}` })),
    { key: "food", label: "Top restaurants" },
    { key: "highlights", label: "Highlights" },
  ];
  const [tab, setTab] = useState(tabs[0]?.key || "food");
  const day = plan.days.find((d) => `day-${d.day}` === tab);

  return (
    <>
      <section className="results-head">
        <h1>{plan.title}</h1>
        <p>{plan.summary}</p>
        <div className="actions">
          <button className="btn ghost" onClick={onReset}>
            ← Change my preferences
          </button>
          <button className="btn ghost" onClick={() => window.print()}>
            Print / save as PDF
          </button>
        </div>
      </section>

      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.key} role="tab" className="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {day && (
        <section>
          <h2 className="day-theme">{day.theme}</h2>
          <div className="timeline">
            {day.stops.map((s) => (
              <div className="stop" key={s.placeId}>
                <div className="stop-time">{s.time}</div>
                <PlaceCard place={plan.places[s.placeId]} why={s.why} tip={s.tip} />
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "food" && (
        <section className="grid">
          {plan.restaurants.map((r) => (
            <PlaceCard key={r.placeId} place={plan.places[r.placeId]} why={r.why} />
          ))}
        </section>
      )}

      {tab === "highlights" && (
        <section className="grid">
          {plan.highlights.map((r) => (
            <PlaceCard key={r.placeId} place={plan.places[r.placeId]} why={r.why} />
          ))}
        </section>
      )}

      {plan.notes.length > 0 && (
        <aside className="notes">
          <h2>Good to know</h2>
          <ul>
            {plan.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </aside>
      )}

      {(plan.savedNotInPlan ?? []).length > 0 && (
        <section style={{ marginTop: 26 }}>
          <h2 className="day-theme">From your saves, but not in this plan</h2>
          <p className="muted" style={{ marginTop: -8 }}>
            We found these from your links, but they didn&apos;t fit this trip&apos;s area or schedule.
          </p>
          <div className="grid">
            {(plan.savedNotInPlan ?? []).map((id) => (
              <PlaceCard key={id} place={plan.places[id]} />
            ))}
          </div>
        </section>
      )}

      {plan.unmatchedLinks.length > 0 && (
        <p className="muted" style={{ marginTop: 16 }}>
          We couldn&apos;t match {plan.unmatchedLinks.length} of your saved link
          {plan.unmatchedLinks.length > 1 ? "s" : ""} to a Chicagoland place. If the video doesn&apos;t name the place,
          add it after a bar, e.g. <code>link | Place name</code>.
        </p>
      )}

      {(plan.unsupportedLinks ?? []).length > 0 && (
        <p className="muted" style={{ marginTop: 8 }}>
          {plan.unsupportedLinks.length} link{plan.unsupportedLinks.length > 1 ? "s were" : " was"} skipped: only TikTok
          and Instagram links are supported right now.
        </p>
      )}

      <p className="google-attrib">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/google-maps-logo.svg" alt="Google Maps" height={13} className="google-logo" />
        Ratings, review counts, photos and place details from Google Maps. Opening hours can change, so check before you go.
      </p>
    </>
  );
}
