"use client";

const OFFLINE = "You appear to be offline. Check your internet connection, then try again.";
const NETWORK = "We could not reach ServiTrust. Check your internet connection and try again.";

type State = { error?: string; network?: boolean; fields?: Record<string, string> };

// Wraps a server action so a dropped connection gives a clear message instead of a crash,
// and keeps what the person typed (never passwords).
export function guard<S extends State>(action: (prev: S, payload: FormData) => Promise<S>) {
  return async (prev: S, payload: FormData): Promise<S> => {
    const typed: Record<string, string> = {};
    payload.forEach((v, k) => {
      if (typeof v === "string" && !/password|confirm/i.test(k)) typed[k] = v;
    });
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return { ...prev, fields: typed, error: OFFLINE, network: true, fieldErrors: undefined };
    }
    try {
      return await action(prev, payload);
    } catch (e) {
      // A redirect after a successful login is not an error. Let it through.
      const digest = e && typeof e === "object" && "digest" in e ? String((e as { digest: unknown }).digest) : "";
      if (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND")) throw e;
      return { ...prev, fields: typed, error: NETWORK, network: true, fieldErrors: undefined };
    }
  };
}
