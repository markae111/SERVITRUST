"use server";

import { revalidatePath } from "next/cache";
import { requireRole, getVendorState, vendorIsLive } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { paymentMode } from "@/lib/payments";
import { BANKS } from "@/lib/banks";
import { typed } from "@/lib/actionHelpers";

export type BankState = { error?: string; network?: boolean; done?: string; fields?: Record<string, string>; fieldErrors?: Record<string, string> };

export async function saveBank(_p: BankState, fd: FormData): Promise<BankState> {
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) return { error: "Your vendor account must be approved first." };
  const f = typed(fd);
  const code = (f.bank_code ?? "").trim();
  const number = (f.account_number ?? "").replace(/\s/g, "");
  const fieldErrors: Record<string, string> = {};
  if (!BANKS.some((b) => b.code === code)) fieldErrors.bank_code = "Choose your bank.";
  if (!/^\d{10}$/.test(number)) fieldErrors.account_number = "Enter your 10-digit account number.";
  const simulated = paymentMode() === "simulated";
  let name = (f.account_name ?? "").trim();
  if (simulated && name.length < 2) fieldErrors.account_name = "Enter the name on the account.";
  if (Object.keys(fieldErrors).length) return { fieldErrors, fields: f };
  if (!process.env.SUPABASE_SECRET_KEY) return { error: "Bank details are not set up yet (SUPABASE_SECRET_KEY is missing).", fields: f };

  // Real mode: the bank tells us the real name on the account, so nobody can type a false one.
  if (!simulated) {
    const secret = process.env.FLW_SECRET_KEY;
    if (!secret) return { error: "Payments are not set up yet. Try again later.", fields: f };
    try {
      const r = await fetch("https://api.flutterwave.com/v3/accounts/resolve", {
        method: "POST", headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
        body: JSON.stringify({ account_number: number, account_bank: code }), cache: "no-store",
      });
      const j = (await r.json()) as { status?: string; data?: { account_name?: string } };
      if (j.status !== "success" || !j.data?.account_name) return { error: "We could not find that account. Check the bank and the account number.", fields: f };
      name = j.data.account_name;
    } catch {
      return { error: "We could not reach the bank service. Check your internet connection and try again.", network: true, fields: f };
    }
  }
  const { error } = await createAdminClient().rpc("set_vendor_bank_account", { p_vendor: s.id, p_bank_code: code, p_account_number: number, p_account_name: name });
  if (error) return { error: "We could not save your bank details. Please try again.", fields: f };
  revalidatePath("/vendor/bank");
  return { done: "Your bank details were saved. Payouts to a new account start 24 hours after a change." };
}
