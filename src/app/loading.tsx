export default function Loading() {
  return (
    <main className="st-page" style={{ display: "grid", placeItems: "center", minHeight: "40vh" }}>
      <p role="status" className="st-row st-muted"><span className="st-spin" aria-hidden="true" /> Loading…</p>
    </main>
  );
}
