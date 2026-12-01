-- Dedicated Neon database only, before schema.sql. No Supabase modifications.
create role anon nologin;
create role authenticated nologin;
grant authenticated to current_user;
create schema auth;
revoke all on schema auth from public;
create table auth.users (
 id uuid primary key default gen_random_uuid(), email text not null,
 email_confirmed_at timestamptz, raw_user_meta_data jsonb not null default '{}'
);
create table auth.identities (
 user_id uuid not null references auth.users(id), provider text not null,
 provider_id text not null, primary key(provider,provider_id)
);
create table auth.sessions (
 token_hash text primary key, user_id uuid not null references auth.users(id),
 expires_at timestamptz not null, created_at timestamptz not null default now()
);
create index sessions_expiry on auth.sessions(expires_at);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
revoke all on auth.users,auth.identities,auth.sessions from public,anon,authenticated;
