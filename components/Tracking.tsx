"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useState } from "react";
import { TRACKING_KEY, TRACKING_URL, setConsent, trackItems, trackingOn } from "@/lib/tracking";

const CHOICE = "paw-kolacici-v1";
const OPEN = "paw-kolacici-otvori";

/** Skripta za merenje i traka za saglasnost. */
export default function Tracking() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!trackingOn) return;
    let choice: string | null = null;
    try {
      choice = localStorage.getItem(CHOICE);
    } catch {}
    if (choice) setConsent(choice === "da");
    else setOpen(true);
    const show = () => setOpen(true);
    window.addEventListener(OPEN, show);
    return () => window.removeEventListener(OPEN, show);
  }, []);

  if (!trackingOn) return null;

  const choose = (granted: boolean) => {
    try {
      localStorage.setItem(CHOICE, granted ? "da" : "ne");
    } catch {}
    setConsent(granted);
    setOpen(false);
  };

  return (
    <>
      <Script src={`${TRACKING_URL}/t.js`} data-key={TRACKING_KEY} strategy="afterInteractive" />
      {open && (
        <section className="cookie-bar" aria-label="Kolačići">
          <p>
            Uz tvoj pristanak merimo koji oglasi dovode kupce i te podatke šaljemo kompanijama Meta, Google i TikTok. Sajt radi isto i bez toga.{" "}
            <Link href="/politika-privatnosti">Više o tome</Link>
          </p>
          <div>
            <button type="button" className="btn btn-outline" onClick={() => choose(false)}>
              Odbijam
            </button>
            <button type="button" className="btn btn-outline" onClick={() => choose(true)}>
              Prihvatam
            </button>
          </div>
        </section>
      )}
    </>
  );
}

/** Dugme u podnožju: saglasnost mora da se povuče lako kao što je data. */
export function CookieSettings() {
  if (!trackingOn) return null;
  return (
    <>
      {" · "}
      <button type="button" className="foot-cookies" onClick={() => window.dispatchEvent(new Event(OPEN))}>
        Podešavanja kolačića
      </button>
    </>
  );
}

export function TrackView({ slug, name, price }: { slug: string; name: string; price: number }) {
  useEffect(() => {
    trackItems("view_item", [{ id: slug, name, quantity: 1, price }]);
  }, [slug, name, price]);
  return null;
}
