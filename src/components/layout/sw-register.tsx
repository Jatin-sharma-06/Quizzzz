"use client";

import { useEffect } from "react";

/** Registers the minimal network-only service worker in production so Android/Chrome enables app installation. */
export function SwRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* ignore registration failure on unsupported/restricted browsers */
    });
  }, []);
  return null;
}
