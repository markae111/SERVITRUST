"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PHOTO_TYPES } from "@/lib/photos";
import { deleteAccount, saveProfile } from "@/app/customer/actions";

type Addr = { id: string; label: string; address: string };
const Msg = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => <div className={`banner ${ok ? "ok" : "err"}`} role={ok ? "status" : "alert"}><div>{children}</div></div>;

// Everything on "Profile and settings" that changes something: details, photo, addresses, alerts, password, delete.
export function ProfileClient({ userId, name, phone, email, initials, avatarUrl, addresses, prefs, inProgress }: {
  userId: string; name: string; phone: string; email: string; initials: string; avatarUrl: string | null; addresses: Addr[];
  prefs: { updates: boolean; promos: boolean; messages: boolean }; inProgress: number;
}) {
  const router = useRouter();
  const sb = createClient();
  const [photo, setPhoto] = useState<string | null>(avatarUrl);
  const [pMsg, setPMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [fe, setFe] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [aLabel, setALabel] = useState("");
  const [aText, setAText] = useState("");
  const [aOpen, setAOpen] = useState(false);
  const [aMsg, setAMsg] = useState<string | null>(null);
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [delOpen, setDelOpen] = useState(false);
  const [delText, setDelText] = useState("");
  const [delMsg, setDelMsg] = useState<string | null>(null);
  const [nMsg, setNMsg] = useState<string | null>(null);

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!PHOTO_TYPES.includes(f.type) || f.size > 5 * 1024 * 1024) { setPMsg({ ok: false, t: "Use a JPG, PNG or WebP picture up to 5 MB." }); return; }
    setBusy("photo"); setPMsg(null);
    const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
    const path = `${userId}/avatar-${crypto.randomUUID()}.${ext}`;
    const up = await sb.storage.from("profile-photos").upload(path, f, { contentType: f.type });
    if (up.error) { setPMsg({ ok: false, t: "We could not upload your photo. Please try again." }); setBusy(""); return; }
    const { error } = await sb.from("profiles").update({ avatar_path: path }).eq("id", userId);
    setBusy("");
    if (error) { setPMsg({ ok: false, t: "We could not save your photo. Please try again." }); return; }
    setPhoto(sb.storage.from("profile-photos").getPublicUrl(path).data.publicUrl);
    setPMsg({ ok: true, t: "Photo updated." });
    router.refresh();
  }
  async function onSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy("save"); setPMsg(null); setFe({});
    try {
      const r = await saveProfile(new FormData(e.currentTarget));
      if (!r.ok) { setFe(r.fieldErrors ?? {}); if (r.error) setPMsg({ ok: false, t: r.error }); }
      else { setPMsg({ ok: true, t: r.note ?? "Your changes were saved." }); router.refresh(); }
    } catch { setPMsg({ ok: false, t: "We could not save. Check your internet connection and try again." }); }
    setBusy("");
  }
  async function addAddr() {
    setAMsg(null);
    if (aLabel.trim().length < 1 || aText.trim().length < 5) { setAMsg("Enter a label and the full address."); return; }
    setBusy("addr");
    const { error } = await sb.from("saved_addresses").insert({ label: aLabel.trim(), address: aText.trim() });
    setBusy("");
    if (error) { setAMsg(/row-level|policy/i.test(error.message) ? "You can save up to 5 addresses." : "We could not save the address. Please try again."); return; }
    setALabel(""); setAText(""); setAOpen(false); router.refresh();
  }
  async function delAddr(id: string) {
    await sb.from("saved_addresses").delete().eq("id", id);
    router.refresh();
  }
  async function setPref(col: "notify_booking_updates" | "notify_promotions" | "notify_messages", v: boolean) {
    setNMsg(null);
    const { error } = await sb.from("profiles").update({ [col]: v }).eq("id", userId);
    setNMsg(error ? "We could not save that choice. Please try again." : "Saved.");
    router.refresh();
  }
  async function onPw(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (!cur) { setPwMsg({ ok: false, t: "Enter your current password." }); return; }
    if (nw.length < 8) { setPwMsg({ ok: false, t: "Use at least 8 characters for the new password." }); return; }
    setBusy("pw");
    const chk = await sb.auth.signInWithPassword({ email, password: cur });
    if (chk.error) { setPwMsg({ ok: false, t: "Your current password is not correct." }); setBusy(""); return; }
    const { error } = await sb.auth.updateUser({ password: nw });
    setBusy("");
    if (error) { setPwMsg({ ok: false, t: "We could not change your password. Please try again." }); return; }
    setCur(""); setNw(""); setPwMsg({ ok: true, t: "Your password was changed." });
  }
  async function onDelete() {
    setDelMsg(null);
    if (delText !== "DELETE") { setDelMsg("Type DELETE in capitals to continue."); return; }
    setBusy("del");
    const fd = new FormData(); fd.set("confirm", delText);
    try {
      const r = await deleteAccount(fd);
      if (r && !r.ok) { setDelMsg(r.fieldErrors?.confirm ?? r.error ?? "We could not delete your account."); setBusy(""); }
    } catch (err) {
      if ((err as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw err;
      setDelMsg("We could not delete your account. Check your internet connection and try again."); setBusy("");
    }
  }
  return (
    <>
      <form className="c g" onSubmit={onSave} noValidate>
        <h2 className="h2" style={{ margin: 0 }}>Personal information</h2>
        {pMsg ? <Msg ok={pMsg.ok}><b>{pMsg.ok ? "Saved" : "Not saved"}</b>{pMsg.t}</Msg> : null}
        <div className="r">
          {photo ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={photo} alt="Profile photo" width={88} height={88} style={{ width: 88, height: 88, borderRadius: 44, objectFit: "cover" }} /> : <div style={{ width: 88, height: 88, borderRadius: 44, background: "var(--on-dark)", display: "grid", placeItems: "center", fontWeight: 700, color: "var(--ink-700)", fontSize: 28 }} role="img" aria-label="Photo preview">{initials}</div>}
          <div><b>Profile photo</b><p className="m" style={{ margin: "2px 0 8px" }}>JPG or PNG, up to 5 MB. Shown at 96 by 96 pixels.</p>
            <label className="o" style={{ display: "inline-flex", alignItems: "center", cursor: "pointer" }}>{busy === "photo" ? "Uploading…" : "Upload photo"}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} /></label></div>
        </div>
        <div className="g" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <label className="m">Full name<input className="i" name="name" defaultValue={name} autoComplete="name" />{fe.name ? <span className="field-err" role="alert">{fe.name}</span> : null}</label>
          <label className="m">Phone<input className="i" name="phone" type="tel" defaultValue={phone} autoComplete="tel" placeholder="+2348012345678" />{fe.phone ? <span className="field-err" role="alert">{fe.phone}</span> : null}</label>
          <label className="m">Email<input className="i" name="email" type="email" defaultValue={email} autoComplete="email" />{fe.email ? <span className="field-err" role="alert">{fe.email}</span> : null}</label>
        </div>
        <button className="b p" type="submit" disabled={busy === "save"}>{busy === "save" ? "Saving…" : "Save changes"}</button>
      </form>

      <div className="g" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <div className="c g">
          <h2 className="h2" style={{ margin: 0 }}>Saved addresses</h2>
          {addresses.length ? addresses.map((a) => <div key={a.id} className="r" style={{ justifyContent: "space-between", gap: 8 }}><p className="m" style={{ margin: 0 }}>{a.label} · {a.address}</p><button className="o" type="button" onClick={() => delAddr(a.id)} aria-label={`Remove ${a.label}`} style={{ padding: "4px 10px" }}>Remove</button></div>) : <p className="m" style={{ margin: 0 }}>No saved addresses yet.</p>}
          {aOpen ? (
            <div className="g" style={{ gap: 8 }}>
              <label className="m">Label<input className="i" value={aLabel} onChange={(e) => setALabel(e.target.value)} placeholder="Home" maxLength={40} /></label>
              <label className="m">Address<input className="i" value={aText} onChange={(e) => setAText(e.target.value)} placeholder="Street, area" maxLength={200} /></label>
              {aMsg ? <p className="field-err" role="alert" style={{ margin: 0 }}>{aMsg}</p> : null}
              <div className="r"><button className="b p" type="button" onClick={addAddr} disabled={busy === "addr"}>Save address</button><button className="o" type="button" onClick={() => setAOpen(false)}>Cancel</button></div>
            </div>
          ) : addresses.length < 5 ? <button className="o" type="button" onClick={() => setAOpen(true)}>Add address</button> : <span className="m" style={{ fontSize: 13 }}>You can save up to 5 addresses.</span>}
        </div>
        <div className="c g">
          <h2 className="h2" style={{ margin: 0 }}>Notifications</h2>
          <label className="m"><input type="checkbox" defaultChecked={prefs.updates} onChange={(e) => setPref("notify_booking_updates", e.target.checked)} /> Booking updates</label>
          <label className="m"><input type="checkbox" defaultChecked={prefs.promos} onChange={(e) => setPref("notify_promotions", e.target.checked)} /> Promotions</label>
          <label className="m"><input type="checkbox" defaultChecked={prefs.messages} onChange={(e) => setPref("notify_messages", e.target.checked)} /> New messages</label>
          {nMsg ? <span className="m" role="status" style={{ fontSize: 13 }}>{nMsg}</span> : null}
          <span className="m" style={{ fontSize: 13 }}>See what you have received in <a href="/customer/notifications" style={{ textDecoration: "underline" }}>Notifications</a>.</span>
        </div>
      </div>

      <form className="c g" onSubmit={onPw} noValidate>
        <h2 className="h2" style={{ margin: 0 }}>Password</h2>
        {pwMsg ? <Msg ok={pwMsg.ok}><b>{pwMsg.ok ? "Done" : "Not changed"}</b>{pwMsg.t}</Msg> : null}
        <label className="m">Current password<input className="i" type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" /></label>
        <label className="m">New password<input className="i" type="password" value={nw} onChange={(e) => setNw(e.target.value)} autoComplete="new-password" /></label>
        <div className="r"><button className="b p" type="submit" disabled={busy === "pw"}>{busy === "pw" ? "Updating…" : "Update password"}</button></div>
      </form>

      <div className="c g" style={{ borderColor: "var(--danger)" }}>
        <h2 className="h2" style={{ margin: 0, color: "var(--danger)" }}>Delete account</h2>
        <p className="m" style={{ margin: 0 }}>This removes your profile, saved addresses and messages. Bookings in progress must be completed or cancelled first. Reviews you wrote stay, without your name.</p>
        <div className="r"><button className="o" type="button" style={{ borderColor: "var(--danger)", color: "var(--danger)" }} onClick={() => { setDelOpen(true); setDelText(""); setDelMsg(null); }}>Delete my account</button></div>
      </div>
      {delOpen ? (
        <div className="modal-back" onClick={() => setDelOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="dt" onClick={(e) => e.stopPropagation()}>
            <h2 id="dt">Delete your account?</h2>
            <p>{inProgress > 0 ? `You have ${inProgress} booking${inProgress === 1 ? "" : "s"} in progress. Cancel or complete ${inProgress === 1 ? "it" : "them"} before you delete your account. ` : ""}Once deleted, your data is erased and this cannot be undone.</p>
            <label className="m">Type DELETE to confirm<input className={`i ${delMsg ? "bad" : ""}`} value={delText} onChange={(e) => setDelText(e.target.value)} autoComplete="off" /></label>
            {delMsg ? <p className="field-err" role="alert">{delMsg}</p> : null}
            <div className="r" style={{ justifyContent: "flex-end" }}><button className="o" type="button" onClick={() => setDelOpen(false)}>Keep my account</button><button className="b btn-danger" type="button" onClick={onDelete} disabled={busy === "del"}>{busy === "del" ? "Deleting…" : "Delete account"}</button></div>
          </div>
        </div>
      ) : null}
    </>
  );
}
