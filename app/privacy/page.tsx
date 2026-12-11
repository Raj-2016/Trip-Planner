export const metadata = { title: "Privacy Policy · Chicagoland Trip Planner" };

export default function Privacy() {
  return (
    <div className="prose">
      <h1>Privacy Policy</h1>
      <p className="muted">Template — have this reviewed before launch.</p>
      <h2>What we collect</h2>
      <p>
        The preferences you enter (trip length, interests, likes, dislikes, dietary needs and any links you paste) are sent
        to our server to build your plan. We don&apos;t create accounts and we don&apos;t store your plan on our servers. Your
        profile is saved only in your own browser so the form is pre-filled next time; clear your browser data to remove it.
      </p>
      <p>
        <strong>Links you paste:</strong> TikTok and Instagram links you share are saved, with the post&apos;s public
        caption and the place we matched, so we can review them and feature great videos in other people&apos;s plans.
        We don&apos;t save your preferences or anything else about you with them.
      </p>
      <h2>Services we use</h2>
      <ul>
        <li>
          <strong>Google Maps Platform</strong> for place details, ratings and photos. Google&apos;s use of data is covered by
          the{" "}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
            Google Privacy Policy
          </a>
          , which is incorporated here by reference.
        </li>
        <li>
          <strong>An AI model provider</strong> (Anthropic or OpenAI) receives your preferences to generate the plan.
        </li>
        <li>
          <strong>TikTok and Instagram</strong> embedded players load from those platforms, which may set their own cookies.
        </li>
        <li>
          <strong>Brave Search</strong> (if enabled) receives place names to find related public videos.
        </li>
        <li>
          <strong>Upstash</strong> (if enabled) stores the links you paste.
        </li>
        <li>
          <strong>Vercel</strong> hosts this site and may keep standard server logs.
        </li>
      </ul>
      <h2>Contact</h2>
      <p>QuantamAI · quantamai.us</p>
    </div>
  );
}
