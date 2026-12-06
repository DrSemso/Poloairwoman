# Admin na telefonu i obaveštenja o porudžbinama

Admin (`/admin`) se instalira kao aplikacija na telefon i javlja svaku novu porudžbinu (web push), slično WooCommerce aplikaciji.

## Podešavanje (jednom)
- SQL: `supabase/push.sql` (tabela `private.push_subscriptions` + RPC `push_subscribe`, `push_unsubscribe`, `push_targets`, `push_forget`).
- Vercel env: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:info@poloairwoman.rs`). Ključeve pravi `npx web-push generate-vapid-keys`. Promena ključeva gasi sva postojeća obaveštenja (svako ih uključi ponovo).

## Telefon
- iPhone (iOS 16.4+): Safari → poloairwoman.rs/admin → Podeli → Dodaj na početni ekran. Otvori ikonicu, prijavi se kodom iz emaila, na Pregledu dodirni „Uključi obaveštenja” pa „Dozvoli”. U Safariju (bez ikonice) iPhone ne prima obaveštenja.
- Android (Chrome): poloairwoman.rs/admin → prijava → „Uključi obaveštenja” (i „Instaliraj aplikaciju” za ikonicu).
- „Pošalji probno” proverava da obaveštenje stiže.

Email za svaku porudžbinu i dalje stiže na adrese iz `ADMIN_EMAILS`.
