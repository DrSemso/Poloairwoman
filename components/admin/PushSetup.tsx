"use client";

import { useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase-browser";

type State = "loading" | "unsupported" | "ios-install" | "off" | "on" | "blocked";
type InstallEvent = Event & { prompt: () => Promise<void> };

function keyBytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration("/admin/")) || navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin/" });
}

// Uključivanje obaveštenja o novim porudžbinama na ovom uređaju (telefon ili računar).
export default function PushSetup({ vapidKey }: { vapidKey: string }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [standalone, setStandalone] = useState(true);

  useEffect(() => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const sa = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    setStandalone(sa);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return setState(ios && !sa ? "ios-install" : "unsupported");
      }
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function turnOn() {
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState(perm === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) }));
      const { error } = await browserSupabase().rpc("push_subscribe", { sub: sub.toJSON() });
      if (error) throw error;
      setState("on");
      setMsg("Obaveštenja su uključena. Pošalji probno da proveriš.");
    } catch (e) {
      console.error(e);
      setMsg("Uključivanje nije uspelo. Pokušaj ponovo.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setMsg(null);
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await browserSupabase().rpc("push_unsubscribe", { endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
    setState("off");
    setBusy(false);
  }

  async function test() {
    setBusy(true);
    setMsg(null);
    const sub = await (await registration()).pushManager.getSubscription();
    const r = await fetch("/api/admin/push-test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub?.toJSON()) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Poslato. Obaveštenje treba da stigne za par sekundi." : j.error || "Slanje nije uspelo.");
    setBusy(false);
  }

  if (state === "loading" || state === "unsupported") return null;

  return (
    <section className={`adm-push${state === "on" ? " on" : ""}`}>
      <div>
        <b>{state === "on" ? "Obaveštenja su uključena na ovom uređaju" : "Obaveštenja o novim porudžbinama"}</b>
        {state === "ios-install" && (
          <p>
            Na iPhone-u prvo dodaj admin na početni ekran: u Safariju dodirni <b>Podeli</b> (kvadrat sa strelicom), pa <b>Dodaj na početni ekran</b>. Otvori
            aplikaciju sa ikonice, prijavi se kodom i vrati se ovde.
          </p>
        )}
        {state === "off" && <p>Uključi da telefon zazvoni čim stigne nova porudžbina, kao u WooCommerce aplikaciji.</p>}
        {state === "blocked" && <p>Obaveštenja su blokirana za ovaj sajt. Dozvoli ih u podešavanjima telefona ili pregledača, pa osveži stranicu.</p>}
        {state === "on" && <p>Stiže ti obaveštenje za svaku novu porudžbinu, i kad je aplikacija zatvorena.</p>}
        {msg && <p className="adm-push-msg">{msg}</p>}
      </div>
      <div className="adm-push-btns">
        {install && !standalone && (
          <button className="btn btn-outline" onClick={() => install.prompt().then(() => setInstall(null))}>
            Instaliraj aplikaciju
          </button>
        )}
        {state === "off" && (
          <button className="btn" disabled={busy} onClick={turnOn}>
            {busy ? "Uključujem…" : "Uključi obaveštenja"}
          </button>
        )}
        {state === "on" && (
          <>
            <button className="btn" disabled={busy} onClick={test}>
              Pošalji probno
            </button>
            <button className="btn btn-outline" disabled={busy} onClick={turnOff}>
              Isključi
            </button>
          </>
        )}
      </div>
    </section>
  );
}
