-- Apply after schema.sql and after selecting one initial department.
-- Configured department IDs are resolved from the existing database, never client input.
begin;
create table career_private.enrollment_settings (
 singleton boolean primary key default true check(singleton),
 department_id uuid not null references public.career_departments(id)
);
alter table career_private.enrollment_settings enable row level security;
revoke all on career_private.enrollment_settings from public,anon,authenticated;
do $$
begin
 if (select count(*) from public.career_departments) <> 1 then
  raise exception 'Exactly one initial department is required for student enrollment';
 end if;
 insert into career_private.enrollment_settings(department_id) select id from public.career_departments;
end $$;

create function career_private.enroll_google_student() returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); dept uuid;
begin
 if uid is null then raise exception 'not_authorized' using errcode='42501'; end if;
 -- Never promote, reactivate, or move an existing account, including a teacher.
 if exists(select 1 from public.career_memberships where user_id=uid) then return; end if;
 if not exists(
  select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null
  and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google')
 ) then raise exception 'verified_google_account_required' using errcode='42501'; end if;
 select department_id into dept from career_private.enrollment_settings where singleton;
 if dept is null then raise exception 'enrollment_not_configured' using errcode='22023'; end if;
 insert into public.career_memberships(user_id,department_id,role,active)
 values(uid,dept,'student',true) on conflict(user_id) do nothing;
end $$;
create function public.career_enroll_google_student() returns void
language sql security invoker set search_path='' as $$select career_private.enroll_google_student()$$;
revoke execute on function career_private.enroll_google_student() from public,anon;
revoke execute on function public.career_enroll_google_student() from public,anon;
grant execute on function career_private.enroll_google_student() to authenticated;
grant execute on function public.career_enroll_google_student() to authenticated;
commit;
