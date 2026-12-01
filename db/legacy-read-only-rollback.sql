-- OLD SUPABASE ONLY. Run only with explicit rollback authorization.
begin;
do $$ declare t text; begin
  foreach t in array array['career_departments','career_memberships','career_drafts','career_criteria_versions','career_submissions'] loop
    execute format('drop trigger if exists career_legacy_read_only on public.%I',t);
  end loop;
end $$;
drop function if exists public.career_legacy_read_only();
commit;
