import Link from "next/link";
import { VendorShell } from "@/components/VendorShell";
import { ServiceModal } from "@/components/vend/ServiceModal";
import { durLabel } from "@/lib/durations";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { naira } from "@/lib/format";
import { removeService, toggleService } from "./actions";

export const metadata = { title: "My services · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const bt = { display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" } as const;

export default async function ServicesPage(props: PageProps<"/vendor/services">) {
  const sp = await props.searchParams;
  const s = await requireRole("vendor");
  const supabase = await createClient();
  const { data, error } = await supabase.from("vendor_services").select("id, name, starting_price, warranty_days, included, duration_minutes, description, photo_path, listed").eq("vendor_id", s.id).order("name");
  const rows = data ?? [];
  const editId = one(sp.edit), delId = one(sp.del);
  const editing = rows.find((r) => r.id === editId);
  const deleting = rows.find((r) => r.id === delId);
  const done = one(sp.done), err = one(sp.err);
  const photo = (p: string | null) => (p ? supabase.storage.from("service-photos").getPublicUrl(p).data.publicUrl : null);
  return (
    <VendorShell active="services">
      <div className="r"><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>My services</h1><Link className="b p" href="/vendor/services?new=1" style={bt}>Add service</Link></div>
      {done ? <div className="banner ok" role="status"><div><b>Done</b>{done}</div></div> : null}
      {err || error ? <div className="banner err" role="alert"><div><b>Not done</b>{err || "Could not load your services. Check your internet connection and refresh the page."}</div></div> : null}
      <div className="c">
        <table className="tb"><thead><tr><th scope="col">Photo</th><th scope="col">Service</th><th scope="col">Duration</th><th scope="col">Price</th><th scope="col">Listed</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const url = photo(r.photo_path as string | null);
              return (
                <tr key={r.id as string}>
                  <td data-label="Photo">{url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={url} alt="Service photo" width={56} height={56} style={{ width: 56, height: 56, borderRadius: 10, objectFit: "cover" }} /> : <span className="ph ph-service" role="img" aria-label="No photo yet">No photo</span>}</td>
                  <td data-label="Service"><b>{r.name as string}</b></td>
                  <td data-label="Duration">{durLabel(r.duration_minutes as number | null)}</td>
                  <td data-label="Price">From {naira(r.starting_price as number)}</td>
                  <td data-label="Listed"><span className={`t ${r.listed ? "t-ok" : "t-no"}`}>{r.listed ? "Listed" : "Unlisted"}</span></td>
                  <td data-label="">
                    <div className="r" style={{ gap: 8, flexWrap: "wrap" }}>
                      <Link className="o" href={`/vendor/services?edit=${r.id}`} style={bt} aria-label={`Edit ${r.name}`}>Edit</Link>
                      <form action={toggleService}><input type="hidden" name="id" value={r.id as string} /><input type="hidden" name="listed" value={r.listed ? "false" : "true"} /><button className="o" type="submit">{r.listed ? "Unlist" : "List"}</button></form>
                      <Link className="o" href={`/vendor/services?del=${r.id}`} style={bt} aria-label={`Delete ${r.name}`}>Delete</Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody></table>
        {rows.length === 0 && !error ? <div className="state"><span className="ico" /><h3>No services yet</h3><p>Add your first service so customers can book you.</p><Link className="b p" href="/vendor/services?new=1" style={bt}>Add service</Link></div> : null}
      </div>
      <p className="m" style={{ margin: 0 }}>Prices show as &ldquo;From&rdquo; on your vendor page. Customers offer their own price when they book. You can accept it, send one counter price or decline.</p>
      {one(sp.new) === "1" ? <ServiceModal userId={s.id} /> : null}
      {editing ? <ServiceModal key={editing.id as string} userId={s.id} value={{ id: editing.id as string, name: editing.name as string, price: editing.starting_price as number, duration: editing.duration_minutes as number | null, description: (editing.description as string) ?? "", included: (editing.included as string) ?? "", warranty: (editing.warranty_days as number) ?? 0 }} /> : null}
      {deleting ? (
        <div className="modal-back"><div className="modal" role="dialog" aria-modal="true" aria-label="Delete service">
          <h2>Delete &ldquo;{deleting.name as string}&rdquo;?</h2>
          <p>Customers will no longer see this service. Existing bookings are not affected. To hide it for a while instead, use Unlist.</p>
          <form action={removeService} className="r"><input type="hidden" name="id" value={deleting.id as string} /><Link className="o" href="/vendor/services" style={bt}>Keep service</Link><button className="btn-danger" type="submit">Delete service</button></form>
        </div></div>
      ) : null}
    </VendorShell>
  );
}
