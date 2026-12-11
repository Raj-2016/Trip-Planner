import type { VideoRef } from "@/lib/types";

const SOURCE_LABEL = { curated: "Our pick", yours: "From your saves", web: "Found on the web" } as const;

/** Official TikTok / Instagram players — the video stays hosted by the platform. */
export default function VideoEmbed({ v }: { v: VideoRef }) {
  const platform = v.platform === "tiktok" ? "TikTok" : "Instagram";

  // TikTok photo slideshows can't be embedded, so link out to them instead.
  if (v.format === "photos") {
    return (
      <div className="video">
        <a className="photo-post" href={v.url} target="_blank" rel="noopener noreferrer">
          <span className="photo-post-icon" aria-hidden>
            ▦
          </span>
          <strong>Photo slideshow on TikTok</strong>
          {v.author && <span>by {v.author}</span>}
          {v.caption && <span className="photo-post-caption">{v.caption}</span>}
          <span className="photo-post-cta">Open on TikTok ↗</span>
        </a>
        <div className="vsrc">{SOURCE_LABEL[v.source]}</div>
      </div>
    );
  }

  const size = v.platform === "tiktok" ? { width: 260, height: 462 } : { width: 300, height: 540 };
  return (
    <div className="video">
      <iframe
        src={v.embedUrl}
        width={size.width}
        height={size.height}
        loading="lazy"
        allow="encrypted-media; fullscreen; picture-in-picture; clipboard-write"
        allowFullScreen
        title={`${platform} video${v.author ? ` by ${v.author}` : ""}`}
      />
      <div className="vsrc">
        {SOURCE_LABEL[v.source]}
        {v.author ? ` · ${v.author}` : ""} ·{" "}
        <a href={v.url} target="_blank" rel="noopener noreferrer">
          Open on {platform}
        </a>
      </div>
    </div>
  );
}
