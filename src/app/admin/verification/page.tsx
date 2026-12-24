import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { DataTable, type Row } from "@/components/admin/DataTable";
import { VerifyPanel } from "@/components/admin/VerifyPanel";
import { requireAdminCan } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { AREAS } from "@/lib/areas";
import { nowMs } from "@/lib/customer";
import { rel } from "@/lib/adminFmt";
import { adminAct } from "../ui";

export const metadata = { title: "Verification queue · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const AREA = new Map(AREAS.flatMap(([, o]) => o.map(([k, l]) => [k, l] as [string, string])));
type V = { id: string; business_name: string; category_id: number | null; city: string | null; area?: string | null; submitted_at: string | null };

export default async function AdminVerification(props: PageProps<"/admin/verification">) {
  const sp = await props.searchParams;
  await requireAdminCan("verify");
  const supabase = await createClient();
  const [{ data }, cats] = await Promise.all([supabase.rpc("admin_list_vendors", { p_status: "pending" }), supabase.from("categories").select("id, name")]);
  const queue = ((data ?? []) as V[]).filter((v) => v.submitted_at).sort((a, b) => Date.parse(b.submitted_at as string) - Date.parse(a.submitted_at as string));
  const cat = new Map((cats.data ?? []).map((c) => [c.id as number, c.name as string]));
  const now = nowMs();
  const cur = queue.find((v) => v.id === one(sp.v)) ?? queue[0];
  const { data: curAreas } = cur ? await supabase.from("vendors").select("areas").eq("id", cur.id).maybeSingle() : { data: null };
  const curAreaText = ((curAreas?.areas as string[] | null) ?? []).join(", ");

  let docs: { kind: string; url: string; isImage: boolean }[] = [];
  if (cur) {
    const { data: d } = await supabase.from("vendor_documents").select("kind, path").eq("vendor_id", cur.id).order("created_at", { ascending: false });
    const seen = new Set<string>();
    for (const x of d ?? []) {
      if (seen.has(x.kind as string)) continue;
      seen.add(x.kind as string);
      const { data: s } = await supabase.storage.from("vendor-documents").createSignedUrl(x.path as string, 300);
      if (s?.signedUrl) docs.push({ kind: x.kind as string, url: s.signedUrl, isImage: /\.(jpe?g|png|webp)$/i.test(x.path as string) });
    }
  }
  docs = docs.slice(0, 3);

  const rows: Row[] = queue.map((v) => ({
    id: v.id, name: v.business_name, search: `${v.business_name} ${cat.get(v.category_id ?? -1) ?? ""}`,
    cells: {
      name: <Link className="o" aria-pressed={cur?.id === v.id} href={`/admin/verification?v=${v.id}`} style={{ textDecoration: "none", display: "inline-flex" }}>{v.business_name}</Link>,
      category: cat.get(v.category_id ?? -1) ?? "Not set", submitted: rel(v.submitted_at, now),
    },
    sort: { name: v.business_name, category: cat.get(v.category_id ?? -1) ?? "", submitted: -Date.parse(v.submitted_at as string) },
  }));

  return (
    <AdminShell active="verification">
      <div className="r" style={{ justifyContent: "space-between" }}><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Verification queue</h1><span className="t t-warn">{queue.length} waiting</span></div>
      <div className="g">
        <div className="c g">
          <DataTable searchLabel="Search the queue" placeholder="Search by business or category" noun="applications" sortKey="submitted" selectable onAct={adminAct}
            bulk={[{ label: "Approve selected", act: "vendor_approve", primary: true }]}
            emptyTitle="Nothing in the queue" emptyText="All applications have been reviewed. New vendor sign-ups will appear here."
            cols={[{ key: "name", label: "Business", sort: true }, { key: "category", label: "Category", sort: true }, { key: "submitted", label: "Submitted", sort: true }]} rows={rows} />
        </div>
        {cur ? <VerifyPanel key={cur.id} vendor={{ id: cur.id, name: cur.business_name, category: cat.get(cur.category_id ?? -1) ?? "Not set", area: curAreaText || (cur.area && AREA.get(cur.area)) || cur.city || "Not set" }} docs={docs} onAct={adminAct} />
          : <div className="c"><div className="state"><span className="ico"></span><h3>Queue is clear</h3><p>Every application has been reviewed.</p></div></div>}
      </div>
    </AdminShell>
  );
}
