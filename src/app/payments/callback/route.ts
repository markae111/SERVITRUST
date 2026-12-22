import { NextResponse, type NextRequest } from "next/server";
import { bookingIdFromRef, verifyAndRecord } from "@/lib/payments";

// Flutterwave sends the customer back here after checkout. We never trust the web address:
// we ask Flutterwave directly what happened, then the database decides.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const status = q.get("status") ?? "";
  const txRef = q.get("tx_ref") ?? "";
  const txId = q.get("transaction_id") ?? "";
  const back = (id: number, result: string) =>
    NextResponse.redirect(new URL(id ? `/customer/bookings/${id}?pay=${result}` : `/customer/bookings?pay=${result}`, req.url));

  const refId = bookingIdFromRef(txRef);
  if (status === "cancelled") return back(refId, "cancelled");
  if (!txId) return back(refId, status === "successful" ? "verify_failed" : "failed");
  const { result, bookingId } = await verifyAndRecord(txId);
  return back(bookingId || refId, result);
}
