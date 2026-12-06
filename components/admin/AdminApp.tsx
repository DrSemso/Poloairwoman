"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

// Admin kao aplikacija na telefonu: registruje service worker i osvežava podatke kad se aplikacija ponovo otvori.
export default function AdminApp() {
  const router = useRouter();
  const path = usePathname();
  // Samo pregled i lista porudžbina se sami osvežavaju (da ne smeta dok se uređuje proizvod).
  const live = path === "/admin" || path === "/admin/porudzbine";
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin/" }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!live) return;
    let hidden = 0;
    const onVis = () => {
      if (document.visibilityState === "hidden") hidden = Date.now();
      else if (hidden && Date.now() - hidden > 20_000) router.refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(t);
    };
  }, [router, live]);
  return null;
}
