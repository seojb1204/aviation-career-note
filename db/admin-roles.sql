-- Additive application administrator role. No assignments or auth.users writes here.
begin;
alter table public.career_memberships drop constraint career_memberships_role_check;
alter table public.career_memberships add constraint career_memberships_role_check check(role in ('student','teacher','admin'));
alter table public.career_memberships add column version integer not null default 0 check(version>=0);
create table career_private.membership_audit (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null references auth.users(id),
 target_id uuid not null references auth.users(id),
 department_id uuid not null references public.career_departments(id),
 old_role text not null, new_role text not null,
 old_active boolean not null, new_active boolean not null,
 created_at timestamptz not null default now()
);
create index membership_audit_actor on career_private.membership_audit(actor_id);
create index membership_audit_target on career_private.membership_audit(target_id);
create index membership_audit_department on career_private.membership_audit(department_id);
alter table career_private.membership_audit enable row level security;
revoke all on career_private.membership_audit from public,anon,authenticated;
alter policy submission_read on public.career_submissions using(exists(select 1 from public.career_memberships m where m.user_id=(select auth.uid()) and m.active and m.department_id=career_submissions.department_id and (m.user_id=owner_id or m.role in ('teacher','admin'))));
create or replace function career_private.publish_criteria(p_metrics jsonb,p_expected_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();dept uuid;old_id uuid;new_id uuid:=gen_random_uuid();begin
 select department_id into dept from public.career_memberships where user_id=uid and role in ('teacher','admin') and active;
 if uid is null or dept is null then raise exception 'not_authorized' using errcode='42501';end if;
 if not career_private.valid_metrics(p_metrics) then raise exception 'invalid_metrics' using errcode='22023';end if;
 perform 1 from public.career_departments where id=dept for update;
 select id into old_id from public.career_criteria_versions where department_id=dept order by version_no desc limit 1;
 if old_id is distinct from p_expected_id then raise exception 'criteria_conflict' using errcode='40001';end if;
 insert into public.career_criteria_versions(id,department_id,criteria,created_by) values(new_id,dept,jsonb_build_object('version',new_id,'scope',jsonb_build_object('grade',null,'airline',null),'metrics',p_metrics),uid);
 return new_id;
end $$;

create function career_private.list_members(p_after uuid) returns table(user_id uuid,email text,role text,active boolean,version integer)
language plpgsql security definer set search_path='' as $$
declare dept uuid;
begin
 select m.department_id into dept from public.career_memberships m where m.user_id=auth.uid() and m.role='admin' and m.active;
 if dept is null then raise exception 'not_authorized' using errcode='42501'; end if;
 return query select m.user_id,u.email::text,m.role,m.active,m.version
 from public.career_memberships m join auth.users u on u.id=m.user_id
 where m.department_id=dept and (p_after is null or m.user_id>p_after)
 order by m.user_id limit 50;
end $$;
create function career_private.update_member(p_user_id uuid,p_role text,p_active boolean,p_expected_version integer) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); dept uuid; target public.career_memberships;
begin
 select department_id into dept from public.career_memberships where user_id=actor and role='admin' and active;
 if actor is null or dept is null then raise exception 'not_authorized' using errcode='42501'; end if;
 -- Serialize account changes within a department, then recheck the actor's authorization.
 perform 1 from public.career_departments where id=dept for update;
 if not exists(select 1 from public.career_memberships where user_id=actor and role='admin' and active and department_id=dept) then raise exception 'not_authorized' using errcode='42501'; end if;
 if p_user_id is null or p_user_id=actor then raise exception 'protected_account' using errcode='42501'; end if;
 select * into target from public.career_memberships where user_id=p_user_id and department_id=dept for update;
 if not found then raise exception 'not_authorized' using errcode='42501'; end if;
 if target.role='admin' then raise exception 'protected_account' using errcode='42501'; end if;
 if p_role is null or p_role not in ('student','teacher') or p_active is null or p_expected_version is null then raise exception 'invalid_member_change' using errcode='22023'; end if;
 if target.version<>p_expected_version then raise exception 'membership_conflict' using errcode='40001'; end if;
 if target.role=p_role and target.active=p_active then return; end if;
 update public.career_memberships set role=p_role,active=p_active,version=version+1 where user_id=p_user_id;
 insert into career_private.membership_audit(actor_id,target_id,department_id,old_role,new_role,old_active,new_active)
 values(actor,p_user_id,dept,target.role,p_role,target.active,p_active);
end $$;
create function public.career_list_members(p_after uuid default null) returns table(user_id uuid,email text,role text,active boolean,version integer)
language sql security invoker set search_path='' as $$select * from career_private.list_members(p_after)$$;
create function public.career_update_member(p_user_id uuid,p_role text,p_active boolean,p_expected_version integer) returns void
language sql security invoker set search_path='' as $$select career_private.update_member(p_user_id,p_role,p_active,p_expected_version)$$;
revoke execute on function career_private.list_members(uuid),career_private.update_member(uuid,text,boolean,integer),public.career_list_members(uuid),public.career_update_member(uuid,text,boolean,integer) from public,anon;
grant execute on function career_private.list_members(uuid),career_private.update_member(uuid,text,boolean,integer),public.career_list_members(uuid),public.career_update_member(uuid,text,boolean,integer) to authenticated;
commit;
