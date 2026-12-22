import { revalidatePath } from "next/cache";
import type { BookingState } from "@/app/bookings/actions";

export const typed = (fd: FormData) =>
  Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;

// The database raises plain-English messages for its rules (code P0001). Anything else gets a general message.
export function fail(error: { code?: string; message: string }, fields: Record<string, string> = {}): BookingState {
  return { error: error.code === "P0001" ? error.message : "Something went wrong. Please try again.", fields };
}

export const bookingIdOf = (fd: FormData) => {
  const n = Number(fd.get("booking_id"));
  return Number.isInteger(n) && n > 0 ? n : 0;
};

export function refreshBooking(id: number) {
  revalidatePath("/customer/bookings");
  revalidatePath(`/customer/bookings/${id}`);
  revalidatePath("/vendor/bookings");
  revalidatePath(`/vendor/bookings/${id}`);
  revalidatePath("/vendor/earnings");
  revalidatePath("/vendor/reviews");
}
