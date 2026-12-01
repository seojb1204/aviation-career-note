-- Disable new staff editing without deleting its audit trail.
begin;
revoke all on function public.career_save_student(uuid,jsonb,integer),career_private.save_student(uuid,jsonb,integer) from public,anon,authenticated;
commit;
