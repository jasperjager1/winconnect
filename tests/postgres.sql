-- Run only in an empty disposable CI database. Emulate Supabase-owned roles and auth metadata.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key,email varchar,encrypted_password varchar,invited_at timestamptz,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
\ir ../supabase/001_pilot.sql
insert into auth.users values ('aaaaaaaa-0000-0000-0000-000000000001','test@example.test','test-hash',now(),now(),null,null);
do $$
declare subject uuid:='aaaaaaaa-0000-0000-0000-000000000001';
begin
 if has_table_privilege('anon','public.winconnect_state','SELECT') or has_table_privilege('authenticated','public.winconnect_state','UPDATE') or has_function_privilege('anon','public.wc_session_create(text,uuid)','EXECUTE') then raise exception 'Unexpected public access'; end if;
 if not public.wc_session_create('test-digest',subject) or not exists(select 1 from auth.users where id=subject) then raise exception 'Issue failed'; end if;
 if (select count(*) from public.wc_identity('test-digest'))<>1 then raise exception 'Session lookup failed';end if;
 update auth.users set encrypted_password='changed' where id=subject;
 if exists(select 1 from public.wc_identity('test-digest')) then raise exception 'Password change did not invalidate the session';end if;
 update auth.users set invited_at=null where id=subject;
 if public.wc_session_create('uninvited',subject) then raise exception 'Admission failed';end if;
 if not public.wc_throttle('test',1) then raise exception 'First attempt blocked';end if;
 if public.wc_throttle('test',1) then raise exception 'Limit failed';end if;
end $$;
