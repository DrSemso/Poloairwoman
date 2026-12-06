import "server-only";
import webpush, { type PushSubscription } from "web-push";
import { dbRpc, hasDb } from "./server";

const PUB = process.env.VAPID_PUBLIC_KEY || "";
const PRIV = process.env.VAPID_PRIVATE_KEY || "";
export const vapidPublicKey = PUB;
export const hasPush = !!(PUB && PRIV);
if (hasPush) webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:info@poloairwoman.rs", PUB, PRIV);

export type PushMsg = { title: string; body: string; url?: string; tag?: string };

/** Šalje obaveštenje na jedan uređaj. Vraća "gone" ako uređaj više ne prima obaveštenja. */
export async function pushOne(sub: PushSubscription, msg: PushMsg): Promise<"ok" | "gone" | "error"> {
  if (!hasPush) return "error";
  try {
    await webpush.sendNotification(sub, JSON.stringify(msg), { TTL: 60 * 60 * 24, urgency: "high", timeout: 8000 });
    return "ok";
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) return "gone";
    console.error("push", code, e);
    return "error";
  }
}

/** Obaveštava sve uređaje na kojima je admin uključio obaveštenja. Nikad ne baca grešku. */
export async function pushToAdmins(msg: PushMsg) {
  if (!hasPush || !hasDb) return;
  try {
    const subs = ((await dbRpc("push_targets", {})) || []) as PushSubscription[];
    const res = await Promise.all(subs.map((s) => pushOne(s, msg)));
    const gone = subs.filter((_, i) => res[i] === "gone").map((s) => s.endpoint);
    if (gone.length) await dbRpc("push_forget", { endpoints: gone });
  } catch (e) {
    console.error("push admins", e);
  }
}
