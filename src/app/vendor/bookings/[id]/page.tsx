import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { ProofBox } from "@/components/vend/ProofBox";
import { WarrantyPanel } from "@/app/bookings/WarrantyPanel";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { BOOKING_COLS, type Booking } from "@/lib/bookings";
import { custShort, vendAmount, vendStatus } from "@/lib/vendor";
import { nowMs, timeUi, whenUi } from "@/lib/customer";
import { naira } from "@/lib/format";
import { vArrived, vCancel, vComplete, vDecline } from "../../jobs";
import { FormMemory } from "@/components/FormMemory";

export const metadata = { title: "Booking · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const bt = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;

export default async function VendorBooking(props: PageProps<"/vendor/bookings/[id]">) {
  const { id: raw } = await props.params;
  const sp = await props.searchParams;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked?p=Bookings");
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select(BOOKING_COLS).eq("id", id).eq("vendor_id", s.id).maybeSingle();
  if (!data) notFound();
  const b = data as Booking;
  const now = nowMs();
  const u = vendStatus(b, now);
  const [cn, sc, ph, pf] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", b.customer_id).maybeSingle(),
    supabase.from("booking_scope_items").select("id, item").eq("booking_id", id).order("created_at"),
    supabase.from("booking_photos").select("path").eq("booking_id", id).eq("kind", "request"),
    supabase.from("booking_proofs").select("kind, path").eq("booking_id", id).order("created_at"),
  ]);
  const customer = custShort(cn.data?.full_name as string | undefined);
  const sign = async (bucket: string, paths: string[]) => paths.length ? ((await supabase.storage.from(bucket).createSignedUrls(paths, 3600)).data ?? []).map((x) => x.signedUrl).filter((x): x is string => !!x) : [];
  const [custPhotos, beforeUrls, afterUrls] = await Promise.all([
    sign("booking-photos", (ph.data ?? []).map((p) => p.path as string)),
    sign("job-proofs", (pf.data ?? []).filter((p) => p.kind === "before").map((p) => p.path as string)),
    sign("job-proofs", (pf.data ?? []).filter((p) => p.kind === "after").map((p) => p.path as string)),
  ]);
  const amt = vendAmount(b);
  const agreedLike = ["agreed", "paid", "complete", "released", "disputed"].includes(b.status);
  const lapsed = (b.status === "requested" || b.status === "quoted") && u.group === "declined";
  const done = one(sp.done), err = one(sp.err);
  const back = `/vendor/bookings/${id}`;
  const tag = b.status === "requested" && !lapsed ? { cls: "t t-warn", text: "Customer made an offer" } : { cls: `t ${u.cls}`, text: u.label };
  const closed = ["declined", "withdrawn", "expired", "refunded"].includes(b.status);
  const closedText = b.vendor_cancel_reason ? `You cancelled this job. The customer is being refunded in full. Reason given: ${b.vendor_cancel_reason}.` : b.status === "withdrawn" ? "The customer withdrew this request." : b.status === "declined" ? (b.decline_reason ? `You declined this request. Reason: ${b.decline_reason}.` : "You declined this request. The customer can book another vendor.") : b.status === "refunded" ? "This booking was cancelled and refunded." : "This request expired before it was answered.";
  const canArrive = b.status === "paid" && !b.arrived_at;
  return (
    <VendorShell active="bookings">
      <div className="g">
        <Link href="/vendor/bookings" className="backlink">&larr; Back to bookings</Link>
        <div className="r"><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Booking request #{b.id}</h1><span className={tag.cls}>{tag.text}</span></div>
        {done ? <div className="banner ok" role="status"><div><b>Done</b>{done}</div></div> : null}
        {err ? <div className="banner err" role="alert"><div><b>Not done</b>{err}</div></div> : null}
        {b.status === "agreed" ? <div className="banner ok" role="status"><div><b>Price agreed: {naira(b.agreed_price ?? 0)}</b>The customer has been asked to pay. You will be notified when they have paid, and the money is held until the job is done.</div></div> : null}
        {closed || lapsed ? <div className="banner info" role="status"><div><b>Request closed</b>{lapsed ? "This request expired before it was answered." : closedText}</div></div> : null}
        <div className="g" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <div className="c g">
            <h2 className="h2" style={{ margin: 0 }}>Booking</h2>
            <div className="r"><span className="m">Customer</span><b>{customer}</b></div>
            <div className="r"><span className="m">Service</span><b>{b.service_name}</b></div>
            <div className="r"><span className="m">When</span><b>{whenUi(b.scheduled_for)}</b></div>
            <div className="r"><span className="m">Address</span><b>{b.address}</b></div>
            <div className="r"><span className="m">{agreedLike ? "You will receive" : b.status === "quoted" ? "Your counter price" : "Customer\u2019s offer"}</span><b>{amt == null ? "-" : naira(amt)}</b></div>
            <Link className="o" href={`/vendor/messages?b=${b.id}`} style={bt}>Message customer</Link>
          </div>
          <div className="c g">
            <h2 className="h2" style={{ margin: 0 }}>Problem described by the customer</h2>
            <p style={{ margin: 0 }}>{b.description}</p>
            {custPhotos.length ? <div className="g" style={{ gridTemplateColumns: "1fr 1fr" }}>{custPhotos.map((url, i) => (/* eslint-disable-next-line @next/next/no-img-element */ <img key={i} src={url} alt={`Customer photo ${i + 1}`} style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", borderRadius: 10, border: "1px solid var(--line)" }} />))}</div> : <p className="m" style={{ margin: 0 }}>The customer did not add photos.</p>}
          </div>
        </div>
        {["agreed", "paid", "complete", "released", "disputed"].includes(b.status) && (sc.data ?? []).length ? (
          <div className="c g">
            <div className="r"><h2 className="h2" style={{ margin: 0 }}>Agreed scope</h2><span className="t t-ok">Locked</span></div>
            <p className="m" style={{ margin: 0 }}>Agreed with the customer before the price was accepted. It cannot be changed now.</p>
            <ul style={{ margin: 0 }}>{(sc.data ?? []).map((x) => <li key={x.id as string}>{x.item as string}</li>)}</ul>
          </div>
        ) : null}
        {b.status === "requested" && !lapsed ? (
          <>
            <div className="banner warn" role="status"><div><b>The customer offered {naira(b.offer)}</b>Read the problem above, then accept, send one counter price or decline in Messages.</div></div>
            <div className="r"><Link className="b p" href={`/vendor/messages?b=${b.id}`} style={bt}>Reply in Messages</Link><Link className="o" href={`${back}?decline=1`} style={bt}>Decline</Link></div>
          </>
        ) : null}
        {b.status === "quoted" && !lapsed ? (
          <>
            <div className="banner info" role="status"><div><b>You sent a counter price of {naira(b.quote ?? 0)}</b>You will be notified in Messages when the customer replies.</div></div>
            <div className="r"><Link className="o" href={`/vendor/messages?b=${b.id}`} style={bt}>Open chat</Link></div>
          </>
        ) : null}
        {b.status === "paid" ? (
          <>
            <div className="banner ok" role="status"><div><b>The customer has paid</b>ServiTrust holds the money until the job is done. Do the job, then mark it complete.</div></div>
            <div className="c g">
              <h2 className="h2" style={{ margin: 0 }}>Proof of work</h2>
              <p className="m" style={{ margin: 0 }}>Add photos before you start and after you finish. They cannot be edited or deleted, and they are used if the customer reports a problem.</p>
              <div className="g" style={{ gridTemplateColumns: "1fr 1fr" }}>
                <ProofBox bookingId={b.id} userId={s.id} kind="before" urls={beforeUrls} canAdd />
                <ProofBox bookingId={b.id} userId={s.id} kind="after" urls={afterUrls} canAdd />
              </div>
            </div>
            <div className="c g">
              <h2 className="h2" style={{ margin: 0 }}>Arrival</h2>
              {canArrive ? (
                <form action={vArrived} className="g"><FormMemory id="varrived" /><input type="hidden" name="booking_id" value={b.id} /><input type="hidden" name="back" value={back} />
                  <p className="m" style={{ margin: 0 }}>Tap when you reach the customer. It records the time and counts as on time if you arrive no later than 15 minutes after the booked time. You can tap it from 2 hours before the booked time.</p>
                  <div><button className="o" type="submit">I have arrived</button></div></form>
              ) : (
                <div className="banner ok" role="status"><div><b>Arrival recorded</b>Recorded as {b.arrived_at ? timeUi(b.arrived_at) : ""}{b.arrived_at && new Date(b.arrived_at).getTime() <= new Date(b.scheduled_for).getTime() + 15 * 60000 ? ", on time." : ", after the 15 minute window."}</div></div>
              )}
            </div>
            <div className="r">
              <form action={vComplete}><input type="hidden" name="booking_id" value={b.id} /><input type="hidden" name="back" value={back} /><button className="b p" type="submit">Mark job complete</button></form>
              <Link className="o" href={`/vendor/messages?b=${b.id}`} style={bt}>Open chat</Link>
              <Link className="o" href={`${back}?cancel=1`} style={bt}>Cancel this job</Link>
            </div>
          </>
        ) : null}
        {b.status === "complete" ? <div className="banner info" role="status"><div><b>Marked complete</b>The customer has 24 hours to confirm or report a problem. After that your payout is released automatically.</div></div> : null}
        {["complete", "released", "disputed", "refunded"].includes(b.status) && (beforeUrls.length || afterUrls.length) ? (
          <div className="c g"><h2 className="h2" style={{ margin: 0 }}>Proof of work</h2>
            <div className="g" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <ProofBox bookingId={b.id} userId={s.id} kind="before" urls={beforeUrls} canAdd={false} />
              <ProofBox bookingId={b.id} userId={s.id} kind="after" urls={afterUrls} canAdd={false} />
            </div>
          </div>
        ) : null}
        <WarrantyPanel b={b} role="vendor" />
        {["agreed"].includes(b.status) ? <div className="r"><Link className="o" href={`/vendor/messages?b=${b.id}`} style={bt}>Open chat</Link></div> : null}
      </div>
      {one(sp.cancel) === "1" && b.status === "paid" ? (
        <div className="modal-back"><div className="modal" role="dialog" aria-modal="true" aria-label="Cancel this job">
          <h2>Cancel this job?</h2>
          <p>The customer is refunded in full. Cancelling after payment counts against your Trust Score (jobs not cancelled by the vendor), so only cancel if you really cannot do the job.</p>
          <form action={vCancel} className="g"><FormMemory id="vcancel" /><input type="hidden" name="booking_id" value={b.id} /><input type="hidden" name="back" value={back} />
            <label className="m">Reason for the customer (at least 5 characters)<textarea className="i" name="reason" rows={3} minLength={5} required /></label>
            <div className="r"><Link className="o" href={back} style={bt}>Keep the job</Link><button className="b btn-danger" type="submit">Cancel and refund</button></div></form>
        </div></div>
      ) : null}
      {one(sp.decline) === "1" && b.status === "requested" ? (
        <div className="modal-back"><div className="modal" role="dialog" aria-modal="true" aria-label="Decline booking">
          <h2>Decline this booking?</h2>
          <p>Tell the customer why, so they can find another time or vendor.</p>
          <form action={vDecline} className="g"><FormMemory id="vdecline" /><input type="hidden" name="booking_id" value={String(b.id)} /><input type="hidden" name="back" value="/vendor/bookings" />
            <label className="m">Reason<select className="i" name="reason"><option>I am not available at that time</option><option>The job is outside my service area</option><option>I do not offer this service</option><option>Other</option></select></label>
            <div className="r"><Link className="o" href={back} style={bt}>Keep request</Link><button className="b btn-danger" type="submit">Decline request</button></div></form>
        </div></div>
      ) : null}
    </VendorShell>
  );
}
