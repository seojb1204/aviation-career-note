-- Current Neon only. Apply after current-students.sql and change-log.sql.
begin;
create table career_private.staff_edit_audit (
 id bigint generated always as identity primary key,
 actor_id uuid not null references auth.users(id),
 owner_id uuid not null references public.career_memberships(user_id),
 revision integer not null,
 changed_at timestamptz not null default now()
);
alter table career_private.staff_edit_audit enable row level security;
revoke all on career_private.staff_edit_audit from public,anon,authenticated;
create function career_private.save_student(p_owner uuid,p_career jsonb,p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); dept uuid; r integer; stamp timestamptz;
begin
 if actor is null then raise exception 'not_authorized' using errcode='42501'; end if;
 -- Lock memberships in deterministic order so concurrent revocation cannot race the save.
 perform user_id from public.career_memberships where user_id in(actor,p_owner) order by user_id for share;
 select department_id into dept from public.career_memberships where user_id=actor and active and role in('teacher','admin');
 if dept is null or not exists(select 1 from public.career_memberships where user_id=p_owner and active and role='student' and department_id=dept) then
  raise exception 'not_authorized' using errcode='42501';
 end if;
 if not career_private.valid_career(p_career) then raise exception 'invalid_career' using errcode='22023'; end if;
 if exists(select 1 from jsonb_array_elements(p_career->'entries') e where (e->>'ongoing')::boolean and (e->>'start')::date>(now() at time zone 'Asia/Seoul')::date) then raise exception 'invalid_ongoing_date' using errcode='22023'; end if;
 if p_expected_revision is null or p_expected_revision<0 then raise exception 'invalid_revision' using errcode='22023'; end if;
 update public.career_drafts set career=p_career,revision=revision+1,updated_at=now()
 where owner_id=p_owner and revision=p_expected_revision returning revision,updated_at into r,stamp;
 if r is null then raise exception 'revision_conflict' using errcode='40001'; end if;
 insert into career_private.staff_edit_audit(actor_id,owner_id,revision) values(actor,p_owner,r);
 return jsonb_build_object('revision',r,'updated_at',stamp);
end $$;
create function public.career_save_student(p_owner uuid,p_career jsonb,p_expected_revision integer)
returns jsonb language sql security invoker set search_path='' as $$select career_private.save_student(p_owner,p_career,p_expected_revision)$$;
revoke all on function career_private.save_student(uuid,jsonb,integer),public.career_save_student(uuid,jsonb,integer) from public,anon,authenticated;
grant execute on function career_private.save_student(uuid,jsonb,integer),public.career_save_student(uuid,jsonb,integer) to authenticated;
commit;
