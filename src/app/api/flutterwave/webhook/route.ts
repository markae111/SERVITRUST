import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { verifyAndRecord } from "@/lib/payments";

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// Flutterwave tells us a payment finished, even if the customer closed the browser.
// The secret hash proves it is Flutterwave, and we still re-check the payment with Flutterwave before recording it.
export async function POST(req: NextRequest) {
  const expected = process.env.FLW_WEBHOOK_SECRET_HASH;
  const got = req.headers.get("verif-hash") ?? "";
  if (!expected || !got || !same(got, expected)) return new NextResponse("Unauthorized", { status: 401 });
  let body: { data?: { id?: number | string } } = {};
  try { body = await req.json(); } catch { return new NextResponse("Bad request", { status: 400 }); }
  const id = body.data?.id;
  if (id == null) return NextResponse.json({ received: true });
  const { result } = await verifyAndRecord(String(id));
  // 5xx makes Flutterwave retry later; everything else is final.
  return NextResponse.json({ received: true, result }, { status: result === "verify_failed" ? 503 : 200 });
}
