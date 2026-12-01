-- Apply after schema.sql and admin-roles.sql. Metadata only; no deleted contents.
begin;
create table public.career_changes (
 id bigint generated always as identity primary key,
 owner_id uuid not null references public.career_memberships(user_id),
 revision bigint not null,
 entry_id text,
 kind text not null check(kind in ('added','edited','deleted','profile')),
 changed_at timestamptz not null default now()
);
create index career_changes_owner_id on public.career_changes(owner_id,id desc);
alter table public.career_changes enable row level security;
revoke all on public.career_changes from public,anon,authenticated;
grant select on public.career_changes to authenticated;
create function career_private.can_read_changes(p_owner uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.career_memberships viewer
 join public.career_memberships owner on owner.user_id=p_owner
 where viewer.user_id=auth.uid() and viewer.active and owner.active
 and (viewer.user_id=owner.user_id or (viewer.role in ('teacher','admin') and viewer.department_id=owner.department_id)))
$$;
revoke all on function career_private.can_read_changes(uuid) from public,anon;
grant execute on function career_private.can_read_changes(uuid) to authenticated;
create policy changes_read on public.career_changes for select to authenticated using (
 career_private.can_read_changes(owner_id)
);
create function career_private.record_changes() returns trigger
language plpgsql security definer set search_path='' as $$
declare previous jsonb := '{"entries":[],"profile":{},"confirmed":[]}'::jsonb;
begin
 if tg_op='UPDATE' then previous:=old.career; end if;
 insert into public.career_changes(owner_id,revision,entry_id,kind)
 select new.owner_id,new.revision,coalesce(a.item->>'id',b.item->>'id'),
 case when a.item is null then 'deleted' when b.item is null then 'added' else 'edited' end
 from jsonb_array_elements(new.career->'entries') a(item)
 full join jsonb_array_elements(previous->'entries') b(item) on a.item->>'id'=b.item->>'id'
 where a.item is distinct from b.item;
 if previous->'profile' is distinct from new.career->'profile' or previous->'confirmed' is distinct from new.career->'confirmed' then
 insert into public.career_changes(owner_id,revision,kind) values(new.owner_id,new.revision,'profile');
 end if;
 return new;
end $$;
revoke all on function career_private.record_changes() from public,anon,authenticated;
create trigger career_draft_changes after insert or update on public.career_drafts
 for each row when(new.revision>0) execute function career_private.record_changes();
commit;
