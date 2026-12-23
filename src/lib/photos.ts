import { createClient } from "@/lib/supabase/client";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Uploads pictures to the private booking-photos bucket (in the person's own folder) and records them against the booking.
export async function uploadBookingPhotos(userId: string, bookingId: number, kind: "request" | "report" | "warranty" | "review", files: File[]): Promise<string | null> {
  if (!files.length) return null;
  const supabase = createClient();
  let failed = 0;
  for (const f of files.slice(0, 6)) {
    if (!PHOTO_TYPES.includes(f.type) || f.size > 5 * 1024 * 1024) { failed++; continue; }
    const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
    const path = `${userId}/${bookingId}-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const up = await supabase.storage.from("booking-photos").upload(path, f, { contentType: f.type });
    if (up.error) { failed++; continue; }
    const ins = await supabase.from("booking_photos").insert({ booking_id: bookingId, kind, path });
    if (ins.error) failed++;
  }
  return failed ? `${failed} photo${failed === 1 ? "" : "s"} could not be added (JPG, PNG or WebP, up to 5 MB each).` : null;
}
