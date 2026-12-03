-- Run as the dedicated database owner. No user membership or data changes.
create role career_runtime login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant authenticated to career_runtime;
grant usage on schema auth,public,career_private to career_runtime;
grant select,insert on auth.users,auth.identities to career_runtime;
grant select,insert,delete on auth.sessions to career_runtime;
grant select on public.career_memberships to career_runtime;
create policy runtime_membership_read on public.career_memberships for select to career_runtime using(true);
grant select,insert,update on career_private.editing_drafts to career_runtime;
create policy runtime_editing_access on career_private.editing_drafts to career_runtime using(true) with check(true);
