import { redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { paymentMode } from "@/lib/payments";
import { bankName } from "@/lib/banks";
import { when } from "@/lib/bookings";
import { BankForm } from "./BankForm";

export const metadata = { title: "Bank account · ServiTrust" };

export default async function BankPage() {
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked");
  const supabase = await createClient();
  const { data: acct } = await supabase.from("vendor_bank_accounts").select("bank_code, account_number, account_name, changed_at").eq("vendor_id", s.id).maybeSingle();
  return (
    <VendorShell>
      <h1 className="st-title">Bank account</h1>
      <p className="st-muted">This is where ServiTrust sends your earnings after a job is confirmed.</p>
      {acct ? (
        <div className="st-card st-stack">
          <span className="st-tag ok">Bank account saved</span>
          <table className="st-table">
            <tbody>
              <tr><td>Bank</td><td>{bankName(acct.bank_code)}</td></tr>
              <tr><td>Account number</td><td>ending {acct.account_number.slice(-4)}</td></tr>
              <tr><td>Name</td><td>{acct.account_name}</td></tr>
              <tr><td>Last changed</td><td>{when(acct.changed_at)}</td></tr>
            </tbody>
          </table>
        </div>
      ) : <div className="st-banner warn" role="status"><b>No bank account yet</b>Add one so you can be paid.</div>}
      <div className="st-card st-stack">
        <h2 className="st-h3">{acct ? "Change your bank account" : "Add your bank account"}</h2>
        <div className="st-banner info" role="note"><b>For your safety</b>After any change, payouts wait 24 hours. If you did not make a change, contact ServiTrust straight away.</div>
        <BankForm askName={paymentMode() === "simulated"} />
      </div>
    </VendorShell>
  );
}
