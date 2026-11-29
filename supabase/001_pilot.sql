begin;
create table if not exists public.winconnect_state (
 id text primary key check(id='live'), revision bigint not null, data jsonb not null
);
create schema if not exists winconnect_private;
revoke all on schema winconnect_private from public,anon,authenticated;
alter table public.winconnect_state enable row level security;
revoke all on public.winconnect_state from public,anon,authenticated;
grant select,insert,update on public.winconnect_state to service_role;
create table if not exists winconnect_private.sessions (
 digest text primary key, user_id uuid not null references auth.users(id) on delete cascade,
 password_version text not null, expires_at timestamptz not null
);
create index if not exists sessions_user_idx on winconnect_private.sessions(user_id);
create table if not exists winconnect_private.attempts (
 bucket text primary key, starts timestamptz not null, hits integer not null
);
create or replace function public.wc_session_create(token_digest text, subject uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 delete from winconnect_private.sessions where expires_at <= now();
 insert into winconnect_private.sessions select token_digest,u.id,md5(u.encrypted_password),now()+interval '4 hours'
 from auth.users u where u.id=subject and u.invited_at is not null and u.email_confirmed_at is not null
 and u.deleted_at is null and coalesce(u.banned_until,'-infinity')<=now();
 return found;
end $$;
create or replace function public.wc_identity(token_digest text)
returns table(user_id uuid,email text) language sql stable security definer set search_path='' as $$
 select u.id,u.email::text from winconnect_private.sessions s join auth.users u on u.id=s.user_id
 where s.digest=token_digest and s.expires_at>now() and s.password_version=md5(u.encrypted_password)
 and u.invited_at is not null and u.email_confirmed_at is not null and u.deleted_at is null
 and coalesce(u.banned_until,'-infinity')<=now()
$$;
create or replace function public.wc_session_end(token_digest text)
returns void language sql security definer set search_path='' as $$
 delete from winconnect_private.sessions where digest=token_digest
$$;
create or replace function public.wc_throttle(key_hash text, maximum integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare count_now integer;
begin
 delete from winconnect_private.attempts where starts < now()-interval '1 day';
 insert into winconnect_private.attempts as a values(key_hash,now(),1)
 on conflict(bucket) do update set hits=case when a.starts<=now()-interval '15 minutes' then 1 else a.hits+1 end,
 starts=case when a.starts<=now()-interval '15 minutes' then now() else a.starts end
 returning hits into count_now;
 return count_now<=maximum;
end $$;
revoke all on function public.wc_session_create(text,uuid),public.wc_identity(text),public.wc_session_end(text),public.wc_throttle(text,integer) from public, anon, authenticated;
grant execute on function public.wc_session_create(text,uuid),public.wc_identity(text),public.wc_session_end(text),public.wc_throttle(text,integer) to service_role;
commit;
