import Link from "next/link";
import { CustomerShell } from "@/components/cust/CustomerShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { BOOKING_COLS, type Booking } from "@/lib/bookings";
import { STEP_LABELS, totalLabel, uiStatus, whenUi , nowMs } from "@/lib/customer";
import { naira } from "@/lib/format";
import { answerFix, cancelBooking } from "../actions";
import { FormMemory } from "@/components/FormMemory";

export const metadata = { title: "My bookings · ServiTrust" };

const TABS = [["all", "All"], ["upcoming", "Upcoming"], ["completed", "Completed"], ["cancelled", "Cancelled"]] as const;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const bt = { display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" } as const;

export default async function CustomerBookings(props: PageProps<"/customer/bookings">) {
  const sp = await props.searchParams;
  const s = await requireRole("customer");
  const tab = TABS.some(([k]) => k === one(sp.tab)) ? one(sp.tab) : "all";
  const supabase = await createClient();
  const { data, error } = await supabase.from("bookings").select(BOOKING_COLS).eq("customer_id", s.id).order("created_at", { ascending: false }).limit(100);
  const all = (data ?? []) as Booking[];
  const ids = [...new Set(all.map((b) => b.vendor_id))];
  const { data: vs } = ids.length ? await supabase.from("vendors").select("id, business_name").in("id", ids) : { data: [] };
  const vname = new Map((vs ?? []).map((v) => [v.id as string, v.business_name as string]));
  const now = nowMs();
  const info = (b: Booking) => uiStatus(b, now);
  const shown = all.filter((b) => {
    const st = info(b);
    return tab === "all" || (tab === "upcoming" && st.upcoming) || (tab === "completed" && st.key === "completed") || (tab === "cancelled" && !st.upcoming && st.key !== "completed");
  });
  const wanted = Number(one(sp.b));
  const cur = shown.find((b) => b.id === wanted) ?? shown[0] ?? null;
  const upcoming = shown.filter((b) => info(b).upcoming);
  const past = shown.filter((b) => !info(b).upcoming);
  const link = (b: Booking) => `/customer/bookings?tab=${tab}&b=${b.id}`;
  const item = (b: Booking) => {
    const st = info(b);
    return (
      <Link key={b.id} href={link(b)} className="c r" aria-current={cur?.id === b.id ? "true" : undefined} style={{ textAlign: "left", justifyContent: "space-between", width: "100%", color: "inherit", border: `2px solid ${cur?.id === b.id ? "var(--primary)" : "transparent"}` }}>
        <div><b>{vname.get(b.vendor_id) ?? "Vendor"}</b><div className="m">{b.service_name} · {whenUi(b.scheduled_for)} · #{b.id}</div></div>
        <div style={{ textAlign: "right" }}><b>{totalLabel(b)}</b><div style={{ marginTop: 4 }}><span className={`t ${st.cls}`}>{st.label}</span></div></div>
      </Link>
    );
  };
  const st = cur ? info(cur) : null;
  const { data: claimRow } = cur && cur.status === "released"
    ? await supabase.from("warranty_claims").select("id, status, vendor_response, resolution_note, claim_no").eq("booking_id", cur.id).order("created_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  const CLAIM: Record<string, string> = { open: "Waiting for the vendor", fixed: "The vendor says it is fixed", closed: "Closed: fixed", escalated: "With ServiTrust for a decision", upheld: "Decided in your favour", dismissed: "Decided in the vendor's favour", ignored: "Closed: the vendor did not respond" };
  const refunded = cur?.status === "refunded" || (cur?.status === "declined" && !!cur.vendor_cancel_reason);
  const canCancel = !!st && ["awaiting", "negreq", "negquote"].includes(st.key);
  const showSteps = !!st && !["cancelled", "declined", "expired"].includes(st.key);
  const vendor = cur ? vname.get(cur.vendor_id) ?? "Vendor" : "";
  const cancelOpen = !!cur && canCancel && one(sp.cancel) === "1";
  const err = one(sp.err);
  const done = one(sp.done);
  return (
    <CustomerShell active="bookings">
      <div className="r" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>My bookings</h1></div>
      <div className="r" role="tablist" aria-label="Filter bookings" style={{ gap: 10, flexWrap: "wrap" }}>
        {TABS.map(([k, label]) => <Link key={k} href={`/customer/bookings?tab=${k}`} className="tab" role="tab" aria-selected={tab === k} style={{ textDecoration: "none" }}>{label}</Link>)}
      </div>
      {done === "cancelled" ? <div className="banner ok" role="status"><div><b>Booking cancelled</b>You have not been charged. The vendor has been told.</div></div> : null}
      {done === "fix" ? <div className="banner ok" role="status"><div><b>Thank you</b>Your answer was sent.</div></div> : null}
      {err ? <div className="banner err" role="alert"><div><b>Could not cancel</b>{err}</div></div> : null}
      {error ? (
        <div className="state err" role="alert"><h3>We could not load your bookings</h3><p>Check your connection and try again. Nothing was lost.</p><Link className="b" href="/customer/bookings">Try again</Link></div>
      ) : all.length === 0 ? (
        <div className="state"><h3>No bookings yet</h3><p>When you book a vendor, your requests and payments show up here.</p><Link className="b" href="/vendors">Find services</Link></div>
      ) : (
        <div className="g" style={{ gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr)", alignItems: "start" }}>
          <div className="g">
            {upcoming.length ? <h2 className="h2" style={{ margin: 0 }}>Upcoming</h2> : null}
            {upcoming.map(item)}
            {past.length ? <h2 className="h2" style={{ margin: "12px 0 0" }}>Past</h2> : null}
            {past.map(item)}
            {shown.length === 0 ? <div className="state"><h3>Nothing here</h3><p>You have no {tab} bookings.</p><Link className="o" href="/customer/bookings">Show all bookings</Link></div> : null}
          </div>
          {cur && st ? (
            <div className="c g">
              <h2 className="h2" style={{ margin: 0 }}>Booking #{cur.id}</h2>
              {showSteps ? (
                <ol className="steps stack" aria-label="Booking progress">
                  {STEP_LABELS.map((l, i) => <li key={l} className={i < st.stepIndex ? "done" : i === st.stepIndex ? "now" : ""}><span>{l}</span></li>)}
                </ol>
              ) : null}
              {refunded || (cur.status === "withdrawn" && cur.refund_status !== "none") ? <div className="banner ok"><div><b>Cancelled and refunded</b>Your refund of {naira(cur.agreed_price ? cur.agreed_price + (cur.fee ?? 0) : 0)} was issued and should reach your account within 3 working days.</div></div> : null}
              <p className="m" style={{ margin: 0 }}>{vendor} · {cur.service_name} · {cur.address}</p>
              <div className="r" style={{ justifyContent: "space-between" }}><span>Total</span><b>{totalLabel(cur)}</b></div>
              {["negreq", "negquote"].includes(st.key) ? <div className="g" style={{ gap: 4 }}><b>Your description</b><p className="m" style={{ margin: 0 }}>{cur.description}</p></div> : null}
              {st.key === "negreq" ? <><div className="banner info" role="status"><div><b>Waiting for {vendor} to reply</b>They have your description and your offer. The reply will arrive in Messages. You pay only after you agree on a price.</div></div><Link className="o" href={`/customer/messages?b=${cur.id}`} style={bt}>Open chat</Link></> : null}
              {st.key === "negquote" ? <><div className="banner info" role="status"><div><b>{vendor} sent a counter price</b>Accept it or decline in Messages. Your total would be {totalLabel(cur)} with the 10% service fee.</div></div><Link className="b p" href={`/customer/messages?b=${cur.id}`} style={bt}>Reply in Messages</Link></> : null}
              {["declined", "withdrawn", "expired"].includes(cur.status) ? <div className="banner info" role="status"><div><b>Request closed</b>{cur.status === "withdrawn" ? "You withdrew this request." : cur.status === "expired" ? "The request expired without an answer." : cur.vendor_cancel_reason ? `The vendor cancelled this job. Reason: ${cur.vendor_cancel_reason}.` : "The vendor declined this request."} You have not been charged.</div></div> : null}
              {st.key === "awaiting" ? <Link className="b" href={`/customer/bookings/${cur.id}/pay`}>Pay now</Link> : null}
              {st.key === "confirm" ? <><Link className="b p" href={`/customer/bookings/${cur.id}/confirm`}>Confirm job completed</Link><Link className="o" href={`/customer/bookings/${cur.id}/report?from=confirm`}>Report a problem</Link></> : null}
              {st.key === "completed" ? <><Link className="b p" href={`/customer/reviews?b=${cur.id}`}>Leave a review</Link><Link className="o" href={`/customer/bookings/${cur.id}/receipt`}>View receipt</Link>{cur.warranty_until && new Date(cur.warranty_until).getTime() > now ? <Link className="o" href={`/customer/bookings/${cur.id}/warranty`}>Report a problem with the work</Link> : null}</> : null}
              {["awaiting", "paid"].includes(st.key) ? <Link className="o" href={`/customer/messages?b=${cur.id}`}>Message {vendor}</Link> : null}
              {st.key === "paid" ? <Link className="o" href={`/customer/bookings/${cur.id}/receipt`}>View receipt</Link> : null}
              {claimRow ? (
                <div className="g" style={{ gap: 8, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                  <div className="r" style={{ justifyContent: "space-between" }}><b>Warranty claim #W-{String(claimRow.claim_no).padStart(2, "0")}</b><span className={`t ${["closed", "upheld"].includes(claimRow.status as string) ? "t-ok" : claimRow.status === "dismissed" || claimRow.status === "ignored" ? "t-no" : "t-warn"}`}>{CLAIM[claimRow.status as string] ?? claimRow.status}</span></div>
                  {claimRow.vendor_response ? <p className="m" style={{ margin: 0 }}><b>Vendor:</b> {claimRow.vendor_response}</p> : null}
                  {claimRow.resolution_note ? <p className="m" style={{ margin: 0 }}><b>ServiTrust:</b> {claimRow.resolution_note}</p> : null}
                  {claimRow.status === "fixed" ? (
                    <form action={answerFix} className="g" style={{ gap: 8 }}><FormMemory id="answerfix" />
                      <input type="hidden" name="booking_id" value={cur.id} /><input type="hidden" name="claim_id" value={claimRow.id as string} />
                      <b>Is the problem fixed?</b>
                      <div className="r"><button className="b p" type="submit" name="decision" value="fixed">Yes, it is fixed</button><button className="o" type="submit" name="decision" value="not_fixed">No, it is still not fixed</button></div>
                    </form>
                  ) : null}
                </div>
              ) : null}
              {canCancel ? <>
                <Link className="o" href={`/customer/bookings?tab=${tab}&b=${cur.id}&cancel=1`} style={bt}>{st.key === "negreq" ? "Withdraw request" : "Cancel booking"}</Link>
              </> : null}
              {["negreq", "awaiting", "paid"].includes(st.key) ? <Link className="backlink" href={`/customer/bookings/${cur.id}/report?from=booking`}>Report a problem with this booking</Link> : null}
            </div>
          ) : null}
        </div>
      )}
      {cancelOpen && cur && st ? (
        <div className="modal-back">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ct">
            <h2 id="ct">{st.key === "negreq" ? `Withdraw request #${cur.id}?` : `Cancel booking #${cur.id}?`}</h2>
            <p>{st.key === "awaiting" ? `You have not paid yet, so you will not be charged. ${vendor} is told you cancelled.` : "The vendor has not replied yet, so nothing is charged. They are told you withdrew the request."}{st.key === "negreq" ? "" : " Free cancellation is available up to 24 hours before the booking."}</p>
            <form action={cancelBooking} className="g" style={{ gap: 12 }}><FormMemory id="cancel" />
              <input type="hidden" name="booking_id" value={cur.id} />
              <label className="m">Reason (optional)<select className="i" name="reason" defaultValue="Change of plans"><option>Change of plans</option><option>Found another vendor</option><option>Booked by mistake</option><option>Other</option></select></label>
              <div className="r" style={{ justifyContent: "flex-end" }}>
                <Link className="o" href={`/customer/bookings?tab=${tab}&b=${cur.id}`} style={bt}>{st.key === "negreq" ? "Keep request" : "Keep booking"}</Link>
                <button className="b btn-danger" type="submit">{st.key === "negreq" ? "Withdraw request" : "Cancel booking"}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </CustomerShell>
  );
}
