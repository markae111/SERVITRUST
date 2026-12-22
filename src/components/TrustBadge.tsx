export type Trust = {
  label: string;
  score: number | null;
  finished_jobs: number;
  completed_jobs: number;
  avg_rating: number | null;
  review_count: number;
  completion_percent: number | null;
  on_time_percent: number | null;
  response_percent: number | null;
  not_cancelled_percent: number | null;
} | null;

// The Trust Score in words and a number, so it never depends on colour alone.
export function TrustBadge({ trust }: { trust: Trust }) {
  if (!trust) return <span className="st-tag info">Trust Score not available</span>;
  if (trust.score == null) return <span className="st-tag info">New vendor · no Trust Score yet</span>;
  return <span className="st-tag ok">{trust.label} · Trust Score {trust.score}/100</span>;
}

export function Rating({ avg, count }: { avg: number | null; count: number }) {
  if (!count || avg == null) return <span className="st-muted">No reviews yet</span>;
  return <span><b>{avg.toFixed(1)}</b> out of 5 · {count} review{count === 1 ? "" : "s"}</span>;
}
