-- Poloair Woman: obaveštenja (web push) o novim porudžbinama na telefonu vlasnika.
-- Pretplata = jedan uređaj (telefon/računar) na kom je admin uključio obaveštenja.
create table if not exists private.push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  email text not null,
  created_at timestamptz not null default now()
);

-- Admin (ulogovan) uključuje obaveštenja na svom uređaju.
create or replace function public.push_subscribe(sub jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if coalesce(sub->>'endpoint', '') !~ '^https://' or sub->'keys'->>'p256dh' is null or sub->'keys'->>'auth' is null then
    raise exception 'bad_subscription';
  end if;
  insert into private.push_subscriptions(endpoint, p256dh, auth, email)
  values (sub->>'endpoint', sub->'keys'->>'p256dh', sub->'keys'->>'auth', lower(coalesce(auth.jwt()->>'email', '')))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, email = excluded.email;
end $$;
revoke all on function public.push_subscribe(jsonb) from public, anon;
grant execute on function public.push_subscribe(jsonb) to authenticated;

create or replace function public.push_unsubscribe(endpoint text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  delete from private.push_subscriptions s where s.endpoint = push_unsubscribe.endpoint;
end $$;
revoke all on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_unsubscribe(text) to authenticated;

-- Server (sa tajnim ključem) čita listu uređaja i briše one koji više ne postoje.
create or replace function public.push_targets(secret text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if secret is null or secret <> (select value from private.config where key = 'server_secret') then
    raise exception 'forbidden';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'keys', jsonb_build_object('p256dh', s.p256dh, 'auth', s.auth)))
    from private.push_subscriptions s), '[]'::jsonb);
end $$;
revoke all on function public.push_targets(text) from public;
grant execute on function public.push_targets(text) to anon, authenticated;

create or replace function public.push_forget(secret text, endpoints text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if secret is null or secret <> (select value from private.config where key = 'server_secret') then
    raise exception 'forbidden';
  end if;
  delete from private.push_subscriptions s where s.endpoint = any(endpoints);
end $$;
revoke all on function public.push_forget(text, text[]) from public;
grant execute on function public.push_forget(text, text[]) to anon, authenticated;
