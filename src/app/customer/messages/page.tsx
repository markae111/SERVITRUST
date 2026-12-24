import Link from "next/link";
import { CustomerShell } from "@/components/cust/CustomerShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { whenUi, ago } from "@/lib/customer";
import { chatAnswer, chatSend, chatWithdraw } from "../actions";
import { FormMemory } from "@/components/FormMemory";

export const metadata = { title: "Messages · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const CARD = "max-width:min(460px,100%);gap:10px;box-shadow:none;border:1px solid var(--line-strong);background:var(--surface);width:min(460px,100%)";
const css = (s: string) => Object.fromEntries(s.split(";").filter(Boolean).map((p) => { const i = p.indexOf(":"); return [p.slice(0, i).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), p.slice(i + 1).trim()]; })) as React.CSSProperties;
const fee = (n: number) => `Plus 10% service fee: ${naira(Math.round(n * 1.1))} in total`;

type B = { id: number; vendor_id: string; service_name: string; scheduled_for: string; address: string; description: string; offer: number; quote: number | null; agreed_price: number | null; status: string; created_at: string };
type M = { id: string; sender_id: string | null; kind: string; body: string | null; amount: number | null; created_at: string };

export default async function Messages(props: PageProps<"/customer/messages">) {
  const sp = await props.searchParams;
  const s = await requireRole("customer");
  const supabase = await createClient();
  const { data: bs } = await supabase.from("bookings").select("id, vendor_id, service_name, scheduled_for, address, description, offer, quote, agreed_price, status, created_at").eq("customer_id", s.id).order("created_at", { ascending: false }).limit(60);
  const books = (bs ?? []) as B[];
  const ids = books.map((b) => b.id);
  const vids = [...new Set(books.map((b) => b.vendor_id))];
  const [vn, lm, un] = await Promise.all([
    vids.length ? supabase.from("vendors").select("id, business_name").in("id", vids) : { data: [] },
    ids.length ? supabase.from("messages").select("booking_id, kind, body, amount, created_at").in("booking_id", ids).order("created_at", { ascending: false }).limit(300) : { data: [] },
    supabase.rpc("my_unread_by_booking"),
  ]);
  const name = new Map((vn.data ?? []).map((v) => [v.id as string, v.business_name as string]));
  const last = new Map<number, { body: string | null; kind: string; amount: number | null; created_at: string }>();
  for (const m of (lm.data ?? []) as { booking_id: number; kind: string; body: string | null; amount: number | null; created_at: string }[]) if (!last.has(m.booking_id)) last.set(m.booking_id, m);
  const unread = new Map(((un.data ?? []) as { booking_id: number; n: number }[]).map((r) => [Number(r.booking_id), Number(r.n)]));
  const want = Number(one(sp.b));
  const cur = books.find((b) => b.id === want) ?? (one(sp.b) ? undefined : books[0]);
  const open = !!one(sp.b) && !!cur;
  const err = one(sp.err);

  const preview = (b: B) => {
    const l = last.get(b.id);
    if (l && l.kind === "text" && l.body) return l.body;
    return ({ requested: `You offered ${naira(b.offer)}`, quoted: `Counter price: ${naira(b.quote ?? 0)}`, agreed: `Price agreed: ${naira(b.agreed_price ?? 0)}`, withdrawn: "Request withdrawn", paid: "Paid", complete: "Job marked complete", declined: "Request closed" } as Record<string, string>)[b.status] ?? "Open";
  };

  let msgs: M[] = [];
  if (cur) {
    const r = await supabase.from("messages").select("id, sender_id, kind, body, amount, created_at").eq("booking_id", cur.id).order("created_at");
    msgs = (r.data ?? []) as M[];
    await supabase.rpc("mark_booking_read", { p_booking: cur.id });
  }
  const vendor = cur ? name.get(cur.vendor_id) ?? "Vendor" : "";
  const ini = vendor.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const locked = !cur || !["agreed", "paid", "complete", "disputed"].includes(cur.status);
  const BT: Record<string, string> = {
    requested: `Waiting for ${vendor} to reply to your offer. You can send messages once a price is agreed.`,
    quoted: `${vendor} sent a counter price. Accept or decline below.`,
    agreed: "Price agreed. Pay now to confirm your booking.",
    paid: "Paid. Your booking is confirmed.",
    complete: "The vendor marked the job complete. Confirm it in My bookings to release payment.",
    declined: "This request is closed.",
    withdrawn: "You withdrew this request. You have not been charged.",
    expired: "This request expired because the vendor did not reply. You have not been charged.",
  };
  const counters = msgs.filter((m) => m.kind === "counter");
  const lastCounter = counters[counters.length - 1];
  const closedBy = cur && ["declined", "withdrawn", "expired"].includes(cur.status);

  return (
    <CustomerShell active="messages">
      <div style={{ flex: 1, padding: "32px 40px" }} className="g ml" data-open={open ? "1" : "0"}>
        <div className="r ml-top" style={{ justifyContent: "space-between", alignItems: "center", flex: 1 }}><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Messages</h1></div>
        {!books.length ? <div className="c"><p className="m" style={{ margin: 0 }}>No conversations yet. When you send a booking request, the chat with the vendor appears here.</p></div> : (
          <div className="g ml-grid" style={{ gridTemplateColumns: "300px 1fr", alignItems: "start" }}>
            <div className="c g ml-list" style={{ gap: 4 }} role="list" aria-label="Conversations">
              {books.map((b) => {
                const n = unread.get(b.id) ?? 0;
                const on = cur?.id === b.id;
                return (
                  <Link key={b.id} href={`/customer/messages?b=${b.id}`} role="listitem" aria-current={on ? "true" : undefined} style={{ textAlign: "left", display: "block", width: "100%", background: on ? "var(--primary-50)" : "transparent", borderRadius: 10, padding: "10px 12px", font: "inherit", color: "inherit", textDecoration: "none", boxSizing: "border-box" }}>
                    <span className="r" style={{ justifyContent: "space-between", gap: 8 }}><b>{name.get(b.vendor_id) ?? "Vendor"}</b>{n > 0 ? <span className="nb" style={{ margin: 0 }} aria-label={`${n} unread`}>{n}</span> : null}</span>
                    <span className="m" style={{ display: "block", fontSize: 14, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{preview(b)}</span>
                  </Link>
                );
              })}
            </div>
            {cur ? (
              <div className="c g ml-chat" style={{ minHeight: 620, alignContent: "start" }}>
                <div className="ml-hd">
                  <Link className="ml-back" href="/customer/messages" aria-label="Back to conversations"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg></Link>
                  <span className="ml-av" aria-hidden="true">{ini}</span>
                  <div className="ml-who"><b>{vendor}</b><span className="m">{cur.service_name} · #{cur.id}</span></div>
                  <Link className="ml-det o" href={`/customer/bookings?b=${cur.id}`}>View details</Link>
                </div>
                {BT[cur.status] ? <div className="ml-ban" role="status">{BT[cur.status]}</div> : null}
                {err ? <div className="banner err" role="alert"><div><b>Not sent</b>{err}</div></div> : null}
                <div className="g" aria-live="polite" style={{ gap: 12 }}>
                  <div className="ml-sys"><span className="ml-sav" aria-hidden="true">S</span><div className="g" style={{ gap: 4 }}><span className="m" style={{ fontSize: 13 }}>ServiTrust</span><div className="ml-sb">Request sent. We have told {vendor}. You can chat freely here once you agree on a price.</div></div></div>
                  <div className="c g" style={css(CARD + ";justify-self:end")}>
                    <div className="r" style={{ justifyContent: "space-between", alignItems: "center" }}><b>Your booking request</b><span className={`t ${cur.status === "requested" ? "t-warn" : "t-ok"}`}>{cur.status === "requested" ? "Waiting for vendor" : "Answered"}</span></div>
                    <div className="m" style={{ margin: 0 }}>{cur.service_name} · {whenUi(cur.scheduled_for)} · {cur.address}</div>
                    <p style={{ margin: 0, fontSize: 15 }}>{cur.description}</p>
                    <div className="r" style={{ justifyContent: "space-between", alignItems: "baseline" }}><span className="m">Your offer</span><b style={{ fontSize: 22 }}>{naira(cur.offer)}</b></div>
                    <div className="m" style={{ margin: 0, fontSize: 13 }}>{fee(cur.offer)}</div>
                    {cur.status === "requested" ? (
                      <form action={chatWithdraw} className="g" style={{ gap: 8, borderTop: "1px solid var(--line)", paddingTop: 10 }}><FormMemory id="chatwithdraw" />
                        <input type="hidden" name="booking_id" value={cur.id} />
                        <div className="r"><button className="o" type="submit">Withdraw request</button></div>
                        <span className="m" style={{ fontSize: 13 }}>You can withdraw until the vendor replies. You will not be charged.</span>
                      </form>
                    ) : null}
                  </div>
                  {msgs.map((m) => {
                    if (m.kind === "offer") return null;
                    if (m.kind === "system") return <div key={m.id} className="ml-sys"><span className="ml-sav" aria-hidden="true">S</span><div className="g" style={{ gap: 4 }}><span className="m" style={{ fontSize: 13 }}>ServiTrust</span><div className="ml-sb">{m.body}</div></div></div>;
                    if (m.kind === "counter") {
                      const isLast = lastCounter?.id === m.id;
                      const live = isLast && cur.status === "quoted";
                      return (
                        <div key={m.id} className="c g" style={css(CARD + ";justify-self:start")}>
                          <div className="r" style={{ justifyContent: "space-between", alignItems: "center" }}><b>Counter price</b><span className={`t ${live ? "t-warn" : "t-ok"}`}>{live ? "Awaiting your reply" : "Answered"}</span></div>
                          <div className="r" style={{ justifyContent: "space-between", alignItems: "baseline" }}><span className="m">Counter price</span><b style={{ fontSize: 22 }}>{naira(m.amount ?? 0)}</b></div>
                          <div className="m" style={{ margin: 0, fontSize: 13 }}>{fee(m.amount ?? 0)}. This is the vendor&rsquo;s last price.</div>
                          {m.body ? <div className="m" style={{ margin: 0, fontSize: 14 }}>{m.body}</div> : null}
                          {live ? (
                            <form action={chatAnswer} className="g" style={{ gap: 8, borderTop: "1px solid var(--line)", paddingTop: 10 }}><FormMemory id="chatanswer" />
                              <input type="hidden" name="booking_id" value={cur.id} />
                              <div className="r"><button className="b p" type="submit" name="decision" value="accept">Accept {naira(m.amount ?? 0)}</button><button className="o" type="submit" name="decision" value="decline">Decline</button></div>
                            </form>
                          ) : null}
                        </div>
                      );
                    }
                    const mine = m.sender_id === s.id;
                    return <div key={m.id} style={css(mine ? "background:linear-gradient(135deg,var(--primary-500),var(--primary-700));color:var(--surface);border-radius:12px;padding:12px;max-width:60%;justify-self:end" : "background:var(--on-dark);border-radius:12px;padding:12px;max-width:60%")} title={ago(m.created_at)}>{m.body}</div>;
                  })}
                  {["agreed", "paid", "complete", "disputed", "released", "refunded"].includes(cur.status) ? (
                    <div className="c g" style={css(CARD + ";justify-self:center")}>
                      <div className="r" style={{ justifyContent: "space-between", alignItems: "center" }}><b>{cur.status === "agreed" ? "Price agreed" : "Paid"}</b><span className="t t-ok">{cur.status === "agreed" ? "Agreed" : "Paid"}</span></div>
                      <div className="r" style={{ justifyContent: "space-between", alignItems: "baseline" }}><span className="m">Agreed price</span><b style={{ fontSize: 22 }}>{naira(cur.agreed_price ?? 0)}</b></div>
                      <div className="m" style={{ margin: 0, fontSize: 13 }}>{cur.status === "agreed" ? `Pay now to confirm the booking. Total with 10% fee: ${naira(Math.round((cur.agreed_price ?? 0) * 1.1))}` : "Payment received. The money is held until the job is done."}</div>
                      {cur.status === "agreed" ? <Link className="b p" href={`/customer/bookings/${cur.id}/pay`} style={{ justifyContent: "center", textDecoration: "none" }}>Pay now</Link> : null}
                    </div>
                  ) : null}
                  {closedBy ? (
                    <div className="c g" style={css(CARD + ";justify-self:center")}>
                      <div className="r" style={{ justifyContent: "space-between", alignItems: "center" }}><b>Request closed</b><span className="t t-no">Closed</span></div>
                      <div className="m" style={{ margin: 0 }}>{cur.status === "withdrawn" ? "You withdrew this request. You have not been charged." : cur.status === "expired" ? "The vendor did not reply in time. You have not been charged." : "This request was declined."}</div>
                    </div>
                  ) : null}
                </div>
                <form action={chatSend} className="r ml-form" style={{ alignSelf: "end" }}>
                  <input type="hidden" name="booking_id" value={cur.id} />
                  <input className="i" style={{ margin: 0 }} name="body" maxLength={2000} autoComplete="off" placeholder={locked ? (closedBy ? "This request is closed" : "Opens once a price is agreed") : "Type a message"} aria-label="Message" disabled={locked} />
                  <button className="b p" type="submit" disabled={locked} aria-label="Send message">Send</button>
                </form>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </CustomerShell>
  );
}
