import { NextResponse, after } from "next/server";
import { revalidateTag } from "next/cache";
import { CATALOG_TAG, getCatalog } from "@/lib/catalog";
import { createSupabasePublic, hasSupabase } from "@/lib/supabase";
import { SITE } from "@/lib/site";
import { rsd } from "@/lib/format";
import { adminEmails, dbRpc, esc, hasDb, hasMail, sendMail } from "@/lib/server";
import { pushToAdmins } from "@/lib/push";
import { reportOrder } from "@/lib/tracking-server";

type Body = {
  customer?: Record<string, string>;
  items?: { slug: string; qty: number }[];
  visitor_id?: string | null;
};

const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Neispravan zahtev." }, { status: 400 });
  }

  const c = body.customer || {};
  const customer = {
    name: clip(c.name, 120),
    phone: clip(c.phone, 40),
    email: clip(c.email, 160),
    address: clip(c.address, 200),
    city: clip(c.city, 80),
    zip: clip(c.zip, 10),
    note: clip(c.note, 1000),
  };
  if (customer.name.split(/\s+/).length < 2 || customer.phone.replace(/\D/g, "").length < 8 || customer.address.length < 4 || customer.city.length < 2 || !/^\d{5}$/.test(customer.zip)) {
    return NextResponse.json({ error: "Proveri podatke za dostavu." }, { status: 400 });
  }

  // Cene i zalihe se uvek proveravaju na serveru, sveže iz baze — ne verujemo korpi iz browsera.
  const wanted = (body.items || []).slice(0, 50);
  const slugs = wanted.map((i) => String(i.slug));
  let live: { slug: string; name: string; price: number; in_stock: boolean; track_stock?: boolean; stock?: number | null }[] = [];
  if (hasSupabase) {
    const { data } = await createSupabasePublic().from("products").select("slug,name,price,in_stock,track_stock,stock").in("slug", slugs).eq("active", true);
    live = data || [];
  }
  if (!live.length) live = (await getCatalog()).filter((p) => slugs.includes(p.slug)).map((p) => ({ slug: p.slug, name: p.name, price: p.price, in_stock: p.inStock }));
  const soldOut = live.filter((p) => !p.in_stock).map((p) => p.name);
  if (soldOut.length) return NextResponse.json({ error: `Nažalost, rasprodato: ${soldOut.join(", ")}. Ukloni iz korpe pa poruči ponovo.` }, { status: 409 });
  const items = wanted
    .map((i) => {
      const p = live.find((x) => x.slug === String(i.slug));
      const qty = Math.max(1, Math.min(20, Math.floor(Number(i.qty) || 1)));
      return p ? { slug: p.slug, name: p.name, price: p.price, qty, total: p.price * qty } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  if (!items.length) return NextResponse.json({ error: "Korpa je prazna." }, { status: 400 });
  const short = items.filter((i) => {
    const p = live.find((x) => x.slug === i.slug);
    return p?.track_stock && i.qty > (p.stock ?? 0);
  });
  if (short.length) {
    const msg = short.map((i) => `${i.name} (na stanju: ${live.find((x) => x.slug === i.slug)?.stock ?? 0})`).join(", ");
    return NextResponse.json({ error: `Nema dovoljno na stanju: ${msg}. Smanji količinu pa poruči ponovo.` }, { status: 409 });
  }

  const subtotal = items.reduce((s, i) => s + i.total, 0);
  const shipping = subtotal >= SITE.freeShippingFrom ? 0 : SITE.shippingPrice;
  const total = subtotal + shipping;

  const d = new Date();
  const number = `PAW-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

  if (!hasDb && !hasMail) {
    if (process.env.NODE_ENV !== "production") {
      console.log("[order:dev]", number, customer, items, total);
      return NextResponse.json({ number, dev: true });
    }
    return NextResponse.json({ error: `Online porudžbine se upravo podešavaju. Poruči telefonom ili Viberom: ${SITE.phone}` }, { status: 503 });
  }

  let saved = false;
  if (hasDb) {
    try {
      await dbRpc("place_order", { o: { number, customer, items, subtotal, shipping, total } });
      saved = true;
      revalidateTag(CATALOG_TAG); // zalihe su se promenile
    } catch (e) {
      const m = String(e).match(/out_of_stock:([^:"]+):(\d+)/);
      if (m) return NextResponse.json({ error: `Nema dovoljno na stanju: ${m[1]} (na stanju: ${m[2]}). Smanji količinu pa poruči ponovo.` }, { status: 409 });
      console.error("order db", e);
    }
  }

  const rows = items.map((i) => `<tr><td>${esc(i.name)}</td><td align="center">${i.qty}</td><td align="right">${rsd(i.total)}</td></tr>`).join("");
  const table = `<table cellpadding="6" style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:14px">${rows}
    <tr><td colspan="2">Dostava</td><td align="right">${shipping ? rsd(shipping) : "Besplatna"}</td></tr>
    <tr><td colspan="2"><b>Ukupno (pouzećem)</b></td><td align="right"><b>${rsd(total)}</b></td></tr></table>`;
  const who = `<p style="font-family:Arial,sans-serif;font-size:14px">${esc(customer.name)}<br>${esc(customer.address)}<br>${esc(customer.zip)} ${esc(customer.city)}<br>Tel: ${esc(customer.phone)}${
    customer.email ? `<br>Email: ${esc(customer.email)}` : ""
  }${customer.note ? `<br><br>Napomena: ${esc(customer.note)}` : ""}</p>`;

  const mailed = await sendMail(adminEmails(), `Nova porudžbina ${number} — ${rsd(total)}`, `<h2 style="font-family:Arial,sans-serif">Nova porudžbina ${number}</h2>${who}${table}`, customer.email || undefined);

  const pieces = items.reduce((s, i) => s + i.qty, 0);
  await pushToAdmins({
    title: `Nova porudžbina · ${rsd(total)}`,
    body: `${customer.name}, ${customer.city} · ${pieces} ${pieces === 1 ? "artikal" : "artikla"}`,
    url: `/admin/porudzbine?q=${encodeURIComponent(number)}`,
    tag: number,
  });

  if (!saved && !mailed) {
    return NextResponse.json({ error: `Porudžbina nije poslata. Pokušaj ponovo ili poruči telefonom: ${SITE.phone}` }, { status: 502 });
  }

  after(() => reportOrder({ number, total, customer, items, visitorId: clip(body.visitor_id, 40) }));

  if (customer.email) {
    await sendMail(
      [customer.email],
      `Hvala na porudžbini ${number} — Poloair Woman`,
      `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1a1a1a"><h2 style="font-weight:normal">Hvala na porudžbini!</h2>
       <p>Primili smo tvoju porudžbinu <b>${number}</b>. Šaljemo je u roku od 24h, a plaćaš kuriru pouzećem.</p>${table}
       <p>Adresa za dostavu:</p>${who}<p>Pitanja? Pozovi ili piši na Viber: ${SITE.phone}</p></div>`,
      adminEmails()[0]
    );
  }

  return NextResponse.json({ number });
}
