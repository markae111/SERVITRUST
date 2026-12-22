"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";

export type ReviewState = { error?: string; done?: string; network?: boolean; fields?: Record<string, string> };

// Approve or reject a vendor. The database writes the audit log and notifies the vendor.
export async function reviewVendor(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  await requireRole("admin");
  const vendorId = String(formData.get("vendor_id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(vendorId) || (decision !== "approve" && decision !== "reject")) {
    return { error: "Something went wrong. Refresh the page and try again." };
  }
  if (decision === "reject" && reason.length < 5) {
    return { error: "Give the vendor a reason (at least 5 characters) so they know what to fix." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_review_vendor", {
    p_vendor: vendorId,
    p_decision: decision,
    p_reason: decision === "reject" ? reason : null,
  });
  if (error) return { error: error.message };
  revalidatePath("/admin");
  return { done: decision === "approve" ? "Vendor approved." : "Vendor sent back with your reason." };
}
