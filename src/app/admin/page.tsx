import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { ReviewButtons } from "./ReviewButtons";
import { Avatar, vendorPhotoUrl } from "@/components/Avatar";

export const metadata = { title: "Admin · ServiTrust" };

type PendingVendor = {
  id: string;
  business_name: string;
  category_id: number | null;
  city: string | null;
  bio: string | null;
  starting_price: number | null;
  submitted_at: string | null;
  photo_path?: string | null;
};

export default async function AdminHome() {
  await requireRole("admin");
  const supabase = await createClient();

  const { data } = await supabase.rpc("admin_list_vendors", { p_status: "pending" });
  const pending = ((data ?? []) as PendingVendor[]).filter((v) => v.submitted_at);

  const { data: cats } = await supabase.from("categories").select("id, name");
  const catName = new Map((cats ?? []).map((c) => [c.id, c.name]));

  const ids = pending.map((v) => v.id);
  const { data: docs } = ids.length
    ? await supabase.from("vendor_documents").select("vendor_id, kind, path").in("vendor_id", ids)
    : { data: [] as { vendor_id: string; kind: string; path: string }[] };

  // Short-lived links so the admin can look at the private ID files.
  const links = new Map<string, { kind: string; url: string }[]>();
  for (const d of docs ?? []) {
    const { data: signed } = await supabase.storage.from("vendor-documents").createSignedUrl(d.path, 300);
    if (signed?.signedUrl) links.set(d.vendor_id, [...(links.get(d.vendor_id) ?? []), { kind: d.kind, url: signed.signedUrl }]);
  }

  const photoUrls = new Map<string, string | null>();
  for (const v of pending) photoUrls.set(v.id, await vendorPhotoUrl(v.photo_path));

  const head = { count: "exact" as const, head: true };
  const [dsp, pay, ref, rev] = await Promise.all([
    supabase.from("disputes").select("id", head).is("resolved_at", null),
    supabase.from("bookings").select("id", head).eq("status", "released").in("payout_status", ["pending", "failed"]),
    supabase.from("bookings").select("id", head).eq("status", "refunded").in("refund_status", ["pending", "failed"]),
    supabase.from("payments").select("id", head).in("status", ["needs_review", "rejected"]),
  ]);
  const cards: [string, number | null, string][] = [
    ["Vendors to review", pending.length, "/admin"],
    ["Open disputes", dsp.count, "/admin/disputes"],
    ["Payouts waiting", pay.count, "/admin/payments"],
    ["Refunds waiting", ref.count, "/admin/payments"],
    ["Payments to check", rev.count, "/admin/payments"],
  ];

  return (
    <AdminShell>
      <h1 className="st-title">Admin overview</h1>
      <div className="st-grid2">
        {cards.map(([label, n, href]) => (
          <Link key={label} href={href} className="st-card st-stack" style={{ gap: 4, textDecoration: "none", color: "inherit" }}>
            <span className="st-muted">{label}</span><b className="st-h3">{n ?? "?"}</b>
          </Link>
        ))}
      </div>
      <h2 className="st-title">Verification queue</h2>
      {pending.length === 0 ? (
        <div className="st-card"><span className="st-tag ok">All clear</span><p className="st-muted">No vendors are waiting for review.</p></div>
      ) : (
        pending.map((v) => (
          <section key={v.id} className="st-card" aria-label={v.business_name}>
            <div className="st-row" style={{ justifyContent: "space-between" }}>
              <div className="st-row">
                <Avatar url={photoUrls.get(v.id) ?? null} name={v.business_name} size={56} />
                <h2 className="st-h3">{v.business_name}</h2>
              </div>
              <span className="st-tag warn">Pending approval</span>
            </div>
            <table className="st-table">
              <tbody>
                <tr><th scope="row">Category</th><td>{v.category_id ? catName.get(v.category_id) ?? "Unknown" : "Not set"}</td></tr>
                <tr><th scope="row">City</th><td>{v.city || "Not set"}</td></tr>
                <tr><th scope="row">Starting price</th><td>{v.starting_price != null ? `₦${v.starting_price.toLocaleString("en-NG")}` : "Not set"}</td></tr>
                <tr><th scope="row">About</th><td>{v.bio || "Not set"}</td></tr>
                <tr><th scope="row">Submitted</th><td>{v.submitted_at ? new Date(v.submitted_at).toLocaleString("en-NG") : ""}</td></tr>
                <tr>
                  <th scope="row">Documents</th>
                  <td>
                    {(links.get(v.id) ?? []).length === 0
                      ? "None"
                      : (links.get(v.id) ?? []).map((l, i) => (
                          <a key={i} href={l.url} target="_blank" rel="noreferrer" style={{ color: "var(--primary)", fontWeight: 700, marginRight: 12 }}>
                            View {l.kind === "id" ? "ID" : l.kind}
                          </a>
                        ))}
                  </td>
                </tr>
              </tbody>
            </table>
            <ReviewButtons vendorId={v.id} />
          </section>
        ))
      )}
    </AdminShell>
  );
}
