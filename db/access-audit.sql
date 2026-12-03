-- Additive migration: metadata only, no student record contents.
begin;
create table career_private.access_audit (
 id bigint generated always as identity primary key,
 actor_id uuid not null, department_id uuid not null,
 kind text not null, owner_ids uuid[] not null,
 created_at timestamptz not null default now()
);
create index access_audit_actor_time on career_private.access_audit(actor_id,created_at);
alter table career_private.access_audit enable row level security;
revoke all on career_private.access_audit from public,anon,authenticated;
create function career_private.record_access(p_kind text,p_owners uuid[]) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();dept uuid;actor_role text;begin
 select department_id,role into dept,actor_role from public.career_memberships where user_id=actor and active;
 if dept is null then raise exception 'not_authorized' using errcode='42501';end if;
 if p_kind not in ('students_read','snapshots_read','changes_read','export_excel','export_word','export_pdf') or p_kind is null or p_owners is null or cardinality(p_owners)>1000 then raise exception 'not_authorized' using errcode='42501';end if;
 if exists(select 1 from unnest(p_owners) o where o is null or not exists(select 1 from public.career_memberships m where m.user_id=o and m.department_id=dept and (o=actor or actor_role in ('teacher','admin')))) then raise exception 'not_authorized' using errcode='42501';end if;
 if cardinality(p_owners)>0 then
 insert into career_private.access_audit(actor_id,department_id,kind,owner_ids) values(actor,dept,p_kind,p_owners);
 end if;
end $$;
create function public.career_record_access(p_kind text,p_owners uuid[]) returns void language sql security invoker set search_path='' as $$select career_private.record_access(p_kind,p_owners)$$;
revoke all on function career_private.record_access(text,uuid[]),public.career_record_access(text,uuid[]) from public,anon;
grant execute on function career_private.record_access(text,uuid[]),public.career_record_access(text,uuid[]) to authenticated;
commit;
