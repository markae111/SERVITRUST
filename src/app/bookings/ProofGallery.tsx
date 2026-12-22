import { createClient } from "@/lib/supabase/server";

type Proof = { id: string; kind: "before" | "after"; path: string };

// The job photos. The bucket is private, so each picture gets a link that works for one hour.
export async function ProofGallery({ bookingId }: { bookingId: number }) {
  const supabase = await createClient();
  const { data } = await supabase.from("booking_proofs").select("id, kind, path").eq("booking_id", bookingId).order("created_at");
  const proofs = (data ?? []) as Proof[];
  if (proofs.length === 0) return null;
  const { data: signed } = await supabase.storage.from("job-proofs").createSignedUrls(proofs.map((p) => p.path), 3600);
  const url = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const group = (kind: "before" | "after", title: string) => {
    const items = proofs.filter((p) => p.kind === kind);
    if (!items.length) return null;
    return (
      <div className="st-stack" style={{ gap: 8 }}>
        <h3 className="st-h3">{title}</h3>
        <div className="st-row" style={{ flexWrap: "wrap" }}>
          {items.map((p, i) => {
            const u = url.get(p.path);
            return u ? (
              <a key={p.id} href={u} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt={`${title} photo ${i + 1} for booking ${bookingId}`} style={{ width: 120, height: 120, objectFit: "cover", borderRadius: 12 }} />
              </a>
            ) : null;
          })}
        </div>
      </div>
    );
  };
  return (
    <div className="st-card st-stack">
      <h2 className="st-h3">Photos of the work</h2>
      {group("before", "Before the job")}
      {group("after", "After the job")}
    </div>
  );
}
