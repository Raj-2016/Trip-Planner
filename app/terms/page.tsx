export const metadata = { title: "Terms of Use · Chicagoland Trip Planner" };

export default function Terms() {
  return (
    <div className="prose">
      <h1>Terms of Use</h1>
      <p className="muted">Template — have this reviewed before launch.</p>
      <p>
        This trip planner suggests places and itineraries using AI and third-party data. Suggestions are for planning only;
        check opening hours, prices, accessibility and availability with each venue before you go.
      </p>
      <h2>Google Maps</h2>
      <p>
        This app uses Google Maps Platform services. By using this app you agree to be bound by the{" "}
        <a href="https://maps.google.com/help/terms_maps/" target="_blank" rel="noopener noreferrer">
          Google Maps / Google Earth Additional Terms of Service
        </a>{" "}
        and the{" "}
        <a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer">
          Google Terms of Service
        </a>
        .
      </p>
      <h2>Videos</h2>
      <p>
        TikTok and Instagram videos are displayed with each platform&apos;s official embedded player. They are hosted by
        those platforms and belong to their creators. Use of those players is subject to TikTok&apos;s and Instagram&apos;s
        own terms.
      </p>
      <h2>Contact</h2>
      <p>QuantamAI · quantamai.us</p>
    </div>
  );
}
