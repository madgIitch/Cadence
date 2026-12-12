"use client";

import { useEffect } from "react";

/** Registra el service worker mínimo que hace instalable la PWA. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Sin service worker la app sigue funcionando; solo deja de ser instalable.
      });
    }
  }, []);
  return null;
}
