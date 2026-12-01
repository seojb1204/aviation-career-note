-- Read-only latest-career API. Apply after schema.sql and admin-roles.sql.
-- Existing owner-only draft policies and immutable submissions remain unchanged.
begin;
create function career_private.list_current_students(p_after uuid)
returns table(owner_id uuid, career jsonb, revision integer, updated_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare dept uuid;
begin
 select m.department_id into dept from public.career_memberships m
 where m.user_id=auth.uid() and m.active and m.role in ('teacher','admin');
 if dept is null then raise exception 'not_authorized' using errcode='42501'; end if;
 return query
 select d.owner_id,d.career,d.revision,d.updated_at
 from public.career_drafts d join public.career_memberships m on m.user_id=d.owner_id
 where m.department_id=dept and m.active and m.role='student'
 and (p_after is null or d.owner_id>p_after)
 order by d.owner_id limit 50;
end $$;
create function public.career_list_current_students(p_after uuid default null)
returns table(owner_id uuid, career jsonb, revision integer, updated_at timestamptz)
language sql security invoker set search_path='' as $$
 select * from career_private.list_current_students(p_after)
$$;
revoke execute on function career_private.list_current_students(uuid), public.career_list_current_students(uuid) from public,anon,authenticated;
grant execute on function career_private.list_current_students(uuid), public.career_list_current_students(uuid) to authenticated;
commit;
