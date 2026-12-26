// Merenje oglasa. Bez ove dve promenljive sajt radi kao i pre: nema skripte, trake ni slanja.
export const TRACKING_URL = process.env.NEXT_PUBLIC_PRACENJE_URL || "";
export const TRACKING_KEY = process.env.NEXT_PUBLIC_PRACENJE_KEY || "";
export const trackingOn = !!(TRACKING_URL && TRACKING_KEY);

export type TrackItem = { id: string; name: string; quantity: number; price: number };
type Call = ["consent", boolean] | ["track", string, { value: number; currency: string; items: TrackItem[] }?];
type Konv = { push: (call: Call) => void; visitorId?: () => string | null };

declare global {
  interface Window {
    konv?: Konv;
  }
}

// Dok se skripta ne učita, pozivi čekaju u nizu koji ona posle preuzme.
function push(call: Call) {
  if (!trackingOn) return;
  window.konv ??= [] as unknown as Konv;
  window.konv.push(call);
}

export const setConsent = (granted: boolean) => push(["consent", granted]);

export const trackItems = (name: "view_item" | "add_to_cart" | "begin_checkout", items: TrackItem[]) =>
  push(["track", name, { value: items.reduce((s, i) => s + i.price * i.quantity, 0), currency: "RSD", items }]);

/** Oznaka posetioca za porudžbinu; null bez saglasnosti. */
export const visitorId = () => (trackingOn && window.konv?.visitorId?.()) || null;
