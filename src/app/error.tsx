"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="st-page st-narrow st-stack" style={{ textAlign: "center", paddingTop: 64 }}>
      <h1 className="st-title">Something went wrong</h1>
      <p className="st-muted">This is on our side. Check your internet connection and try again.</p>
      <div className="st-row" style={{ justifyContent: "center" }}>
        <button type="button" className="st-btn st-primary" onClick={() => reset()}>Try again</button>
        <Link href="/" className="st-btn st-outline">Go to home</Link>
      </div>
    </main>
  );
}
