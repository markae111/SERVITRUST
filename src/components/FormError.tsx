// The error banner at the top of a form. A connection problem looks different from a wrong password,
// and always says so in words (not colour alone).
export function FormError({ error, network, title }: { error?: string; network?: boolean; title: string }) {
  if (!error) return null;
  return network ? (
    <div className="st-banner warn" role="alert"><b>Connection problem</b>{error}</div>
  ) : (
    <div className="st-banner err" role="alert"><b>{title}</b>{error}</div>
  );
}
