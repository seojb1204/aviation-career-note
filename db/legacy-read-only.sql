-- OLD SUPABASE ONLY: nqnlyuxvfaulgcsdkdup. Never apply to Neon.
-- Stop writes from cached clients and SECURITY DEFINER functions; preserve all rows.
begin;
set local lock_timeout='10s';
create or replace function public.career_legacy_read_only() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
  raise exception '커리어노트가 이전되었습니다. https://career-note.freeddns.org/ 에서 이용해 주세요.' using errcode='P0001';
end;
$$;
revoke all on function public.career_legacy_read_only() from public,anon,authenticated;
do $$ declare t text; begin
  foreach t in array array['career_departments','career_memberships','career_drafts','career_criteria_versions','career_submissions'] loop
    execute format('create trigger career_legacy_read_only before insert or update or delete or truncate on public.%I for each statement execute function public.career_legacy_read_only()',t);
  end loop;
end $$;
commit;
