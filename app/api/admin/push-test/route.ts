import { NextResponse } from "next/server";
import type { PushSubscription } from "web-push";
import { createSupabaseServer } from "@/lib/supabase";
import { hasPush, pushOne } from "@/lib/push";

// Probno obaveštenje na uređaj sa kog je admin kliknuo "Pošalji probno".
export async function POST(req: Request) {
  const sb = await createSupabaseServer();
  const { data: ok } = await sb.rpc("is_admin");
  if (!ok) return NextResponse.json({ error: "Nema pristupa." }, { status: 403 });
  if (!hasPush) return NextResponse.json({ error: "Obaveštenja nisu podešena na serveru." }, { status: 503 });
  const sub = (await req.json().catch(() => null)) as PushSubscription | null;
  if (!sub?.endpoint?.startsWith("https://")) return NextResponse.json({ error: "Neispravan uređaj." }, { status: 400 });
  const r = await pushOne(sub, { title: "Probno obaveštenje", body: "Ovako će izgledati obaveštenje o novoj porudžbini.", url: "/admin/porudzbine" });
  return r === "ok" ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Slanje nije uspelo. Isključi pa ponovo uključi obaveštenja." }, { status: 502 });
}
