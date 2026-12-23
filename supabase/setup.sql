-- FLWD v3 - run once in a dedicated Supabase project's SQL Editor.
-- Safe to rerun; existing catalog and sessions are retained.
begin;
create table if not exists public.flwd_catalog (
  id smallint primary key check (id = 1),
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  revision integer not null check (revision >= 1)
);
create table if not exists public.flwd_sessions (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  credential_version text not null check (credential_version ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null
);
create index if not exists flwd_sessions_expiry on public.flwd_sessions(expires_at);
create table if not exists public.flwd_login_rate (
  id smallint primary key check (id = 1),
  window_start timestamptz not null,
  attempts integer not null check (attempts >= 0)
);
alter table public.flwd_catalog enable row level security;
alter table public.flwd_sessions enable row level security;
alter table public.flwd_login_rate enable row level security;
revoke all on public.flwd_catalog, public.flwd_sessions, public.flwd_login_rate from public, anon, authenticated;
grant select, insert, update, delete on public.flwd_catalog, public.flwd_sessions, public.flwd_login_rate to service_role;

-- Compare-and-swap prevents one browser tab from overwriting another's changes.
create or replace function public.flwd_save_config(p_revision integer, p_config jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare next_revision integer;
begin
  if p_revision = 0 then
    insert into public.flwd_catalog(id,config,revision) values (1,p_config,1)
    on conflict (id) do nothing returning revision into next_revision;
  else
    update public.flwd_catalog set config=p_config,revision=revision+1
    where id=1 and revision=p_revision returning revision into next_revision;
  end if;
  if next_revision is null then return null; end if;
  return jsonb_build_object('config',p_config,'revision',next_revision);
end; $$;

-- Reserve a login attempt atomically, across every Vercel function instance.
-- One owner account: a global limit of 20 attempts in each 15-minute window.
create or replace function public.flwd_take_login_attempt()
returns boolean language plpgsql security invoker set search_path = '' as $$
declare used_attempts integer;
begin
  insert into public.flwd_login_rate as rate(id,window_start,attempts) values (1,now(),1)
  on conflict (id) do update set
    attempts=case when rate.window_start <= now()-interval '15 minutes'
      then 1 else least(rate.attempts+1,21) end,
    window_start=case when rate.window_start <= now()-interval '15 minutes'
      then now() else rate.window_start end
  returning attempts into used_attempts;
  delete from public.flwd_sessions where expires_at <= now();
  return used_attempts <= 20;
end; $$;
revoke execute on function public.flwd_save_config(integer,jsonb) from public, anon, authenticated;
revoke execute on function public.flwd_take_login_attempt() from public, anon, authenticated;
grant execute on function public.flwd_save_config(integer,jsonb) to service_role;
grant execute on function public.flwd_take_login_attempt() to service_role;

-- Public-read images only; do NOT put private files or credentials in this bucket.
-- There is deliberately no anon/authenticated write policy.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('flwd-images','flwd-images',true,4194304,array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do update set public=true,file_size_limit=4194304,
  allowed_mime_types=array['image/png','image/jpeg','image/webp','image/gif'];
commit;
