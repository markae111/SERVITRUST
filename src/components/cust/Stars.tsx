export function Stars({ n }: { n: number }) {
  return (
    <span role="img" aria-label={`Rated ${n} out of 5`} style={{ display: "inline-flex", gap: 2, verticalAlign: "middle" }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,2 15.1,8.6 22,9.3 16.8,14 18.2,21 12,17.5 5.8,21 7.2,14 2,9.3 8.9,8.6" fill={i <= n ? "#E8A317" : "#D9DCE1"} /></svg>
      ))}
    </span>
  );
}
