import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chicagoland Trip Planner",
  description: "A personalized Chicagoland itinerary with top-rated food, highlights, and the TikToks and Reels behind them.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <Link href="/" className="brand">
            <span className="stars" aria-hidden>
              ✶✶✶✶
            </span>
            Chicagoland Trip Planner
          </Link>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <p className="google-credit">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/google-maps-logo.svg" alt="Google Maps" height={14} />
          </p>
          <p>
            Place details, ratings and photos from Google Maps. Videos are shown with TikTok&apos;s and Instagram&apos;s
            official players and belong to their creators.
          </p>
          <p>
            <Link href="/terms">Terms of Use</Link> · <Link href="/privacy">Privacy Policy</Link>
          </p>
        </footer>
      </body>
    </html>
  );
}
