"use client";

import { useState } from "react";
import PreferencesForm from "./components/PreferencesForm";
import Results from "./components/Results";
import type { Plan, Preferences } from "@/lib/types";

const STEPS = [
  "Reading your profile…",
  "Searching Google Maps across Chicagoland…",
  "Matching your saved videos…",
  "Building your day-by-day plan…",
  "Finding TikToks and Reels…",
];

export default function Home() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function run(prefs: Preferences) {
    setLoading(true);
    setError(null);
    setPlan(null);
    setStep(0);
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 4000);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(prefs),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      setPlan(data as Plan);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      clearInterval(timer);
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="loading" role="status">
        <div className="spinner" />
        <strong>{STEPS[step]}</strong>
        <span className="muted">This usually takes 15–30 seconds.</span>
      </div>
    );
  }

  if (plan) return <Results plan={plan} onReset={() => setPlan(null)} />;

  return (
    <>
      <section className="hero">
        <h1>Your Chicagoland trip, planned around you.</h1>
        <p>
          Tell us what you love and what you&apos;d skip. We&apos;ll build a day-by-day plan with top-rated spots, the
          restaurants that fit you, and the TikToks and Reels behind them.
        </p>
      </section>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <PreferencesForm onSubmit={run} />
    </>
  );
}
