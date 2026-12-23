"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { saveBank } from "../bank/actions";

const go = (key: "done" | "err", msg: string, extra = ""): never => {
  revalidatePath("/vendor/earnings");
  redirect(`/vendor/earnings?${key}=${encodeURIComponent(msg)}${extra}`);
};

export async function requestPayout(fd: FormData) {
  await requireRole("vendor");
  const amount = Number(String(fd.get("amount") ?? "").replace(/[,\s₦]/g, ""));
  if (!Number.isInteger(amount) || amount <= 0) go("err", "Enter the amount you want to pay out.", "&pay=1");
  const { error } = await (await createClient()).rpc("request_payout", { p_amount: amount });
  if (error) go("err", error.code === "P0001" ? error.message : "We could not send your request. Please try again.", "&pay=1");
  go("done", `Your payout request was sent.`);
}

export async function changeAccount(fd: FormData) {
  const r = await saveBank({}, fd);
  if (r.error) go("err", r.error, "&acct=1");
  if (r.fieldErrors) go("err", Object.values(r.fieldErrors)[0], "&acct=1");
  go("done", r.done ?? "Your payout account was saved.");
}
