"use client";

import { useEffect } from "react";

// Remembers that a page has already loaded in this browser tab. The first load shows the full skeleton;
// refreshes and later page changes only show a quiet version, so the screen does not flash.
export function SeenFlag() {
  useEffect(() => {
    try { sessionStorage.setItem("st-seen", "1"); } catch { /* storage blocked: ignore */ }
  }, []);
  return null;
}
