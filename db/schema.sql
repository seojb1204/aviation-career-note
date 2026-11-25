-- Reviewed schema proposal. Run only against the newly authorized, dedicated project.
-- auth.users and auth.uid() are supplied by Supabase. tests/database.test.ts provides test equivalents.
begin;
create schema if not exists career_private;
revoke all on schema career_private from public, anon;
grant usage on schema career_private to authenticated;

create table public.career_departments (
 id uuid primary key default gen_random_uuid(), name text not null check (length(name) between 1 and 100),
 created_at timestamptz not null default now()
);
create table public.career_memberships (
 user_id uuid primary key references auth.users(id) on delete restrict,
 department_id uuid not null references public.career_departments(id),
 role text not null check(role in ('student','teacher')), active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.career_drafts (
 owner_id uuid primary key references public.career_memberships(user_id),
 career jsonb not null, revision integer not null default 0 check(revision>=0), updated_at timestamptz not null default now()
);
create table public.career_criteria_versions (
 id uuid primary key default gen_random_uuid(), department_id uuid not null references public.career_departments(id),
 criteria jsonb not null, version_no bigint generated always as identity unique, created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index career_criteria_department on public.career_criteria_versions(department_id,version_no desc);
create table public.career_submissions (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.career_memberships(user_id),
 department_id uuid not null references public.career_departments(id), request_id uuid not null,
 source_revision integer not null check(source_revision>=1),
 semester text not null check(semester ~ '^20[0-9]{2}-[12]$'), career jsonb not null,
 criteria_id uuid not null references public.career_criteria_versions(id), criteria jsonb not null,
 consent_at timestamptz not null, submitted_at timestamptz not null default now(),
 unique(owner_id,request_id)
);
create index career_submissions_owner on public.career_submissions(owner_id,submitted_at desc);
create index career_submissions_department on public.career_submissions(department_id,submitted_at desc);
create index career_memberships_department on public.career_memberships(department_id);
create index career_criteria_author on public.career_criteria_versions(created_by);
create index career_submissions_criteria on public.career_submissions(criteria_id);

-- Membership is immutable to application users. No client-supplied metadata grants roles.
alter table public.career_departments enable row level security;
alter table public.career_memberships enable row level security;
alter table public.career_drafts enable row level security;
alter table public.career_criteria_versions enable row level security;
alter table public.career_submissions enable row level security;
revoke all on public.career_departments,public.career_memberships,public.career_drafts,public.career_criteria_versions,public.career_submissions from anon,authenticated;
grant select on public.career_departments,public.career_memberships,public.career_drafts,public.career_criteria_versions,public.career_submissions to authenticated;
create policy own_membership on public.career_memberships for select to authenticated using(user_id=(select auth.uid()));
create policy department_read on public.career_departments for select to authenticated using(exists(select 1 from public.career_memberships m where m.user_id=(select auth.uid()) and m.active and m.department_id=id));
create policy draft_read on public.career_drafts for select to authenticated using(owner_id=(select auth.uid()) and exists(select 1 from public.career_memberships m where m.user_id=(select auth.uid()) and m.active and m.role='student'));
create policy criteria_read on public.career_criteria_versions for select to authenticated using(exists(select 1 from public.career_memberships m where m.user_id=(select auth.uid()) and m.active and m.department_id=career_criteria_versions.department_id));
create policy submission_read on public.career_submissions for select to authenticated using(exists(select 1 from public.career_memberships m where m.user_id=(select auth.uid()) and m.active and m.department_id=career_submissions.department_id and (m.user_id=owner_id or m.role='teacher')));

create function career_private.valid_career(p jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare e jsonb; k text; start_date date; end_date date; cats constant text[]:=array['certificate','language','volunteer','overseas','activity','career','education','award','training'];
begin
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>1048576 or p-array['profile','entries','confirmed'] <> '{}'::jsonb then return false; end if;
 if jsonb_typeof(p->'profile') is distinct from 'object' or (p->'profile')-array['name','studentId','department','grade','email','phone'] <> '{}'::jsonb then return false; end if;
 foreach k in array array['name','studentId','department','grade','email','phone'] loop
  if jsonb_typeof(p->'profile'->k) is distinct from 'string' or length(p->'profile'->>k)>100 then return false; end if;
 end loop;
 if jsonb_typeof(p->'entries') is distinct from 'array' or jsonb_array_length(p->'entries')>1000 or jsonb_typeof(p->'confirmed') is distinct from 'array' then return false; end if;
 for e in select value from jsonb_array_elements(p->'confirmed') loop if jsonb_typeof(e) is distinct from 'string' or not ((e#>>'{}')=any(cats)) then return false; end if; end loop;
 for e in select value from jsonb_array_elements(p->'entries') loop
  if jsonb_typeof(e) is distinct from 'object' or e-array['id','category','title','organization','start','end','ongoing','value','scale','subtype','description']<>'{}'::jsonb then return false; end if;
  foreach k in array array['id','category','title','organization','start','end','subtype','description'] loop
   if jsonb_typeof(e->k) is distinct from 'string' or length(e->>k)>(case when k='description' then 2000 else 100 end) then return false; end if;
  end loop;
  if length(btrim(e->>'id'))=0 or length(btrim(e->>'title'))=0 or not (e->>'category'=any(cats)) or jsonb_typeof(e->'ongoing') is distinct from 'boolean' then return false; end if;
  if e->>'start' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
  start_date:=(e->>'start')::date;
  if e->>'category'=any(array['certificate','language','award']) then
   if (e->>'ongoing')::boolean or e->>'end'<>'' then return false; end if;
  elsif not (e->>'ongoing')::boolean then
   if e->>'end' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
   end_date:=(e->>'end')::date;if end_date<start_date then return false; end if;
  end if;
  foreach k in array array['value','scale'] loop
   if not (e?k) or jsonb_typeof(e->k) not in ('number','null') then return false; end if;
   if jsonb_typeof(e->k)='number' and ((e->>k)::numeric<0 or (e->>k)::numeric>1000000) then return false; end if;
  end loop;
  if e->>'category'='education' and jsonb_typeof(e->'value')='number' and (jsonb_typeof(e->'scale')<>'number' or (e->>'scale')::numeric not in (4,4.3,4.5) or (e->>'value')::numeric>(e->>'scale')::numeric) then return false; end if;
  if e->>'category'='language' and e->>'subtype'='TOEIC' and jsonb_typeof(e->'value')='number' and (e->>'value')::numeric>990 then return false; end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(p->'entries') as items(value) group by items.value->>'id' having count(*)>1) then return false; end if;
 if exists(select 1 from jsonb_array_elements(p->'entries') as items(value) group by items.value->>'category',lower(btrim(items.value->>'title')),btrim(items.value->>'organization'),items.value->>'start' having count(*)>1) then return false; end if;
 return true;
exception when others then return false;
end $$;

create function career_private.valid_metrics(p jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare m jsonb;k text;
begin
 if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 3 and 20 then return false; end if;
 for m in select value from jsonb_array_elements(p) loop
  if jsonb_typeof(m) is distinct from 'object' or m-array['id','name','source','aggregation','unit','target','accepted','subtype']<>'{}'::jsonb then return false; end if;
  foreach k in array array['id','name','source','aggregation','unit','subtype'] loop
   if jsonb_typeof(m->k) is distinct from 'string' or length(m->>k)>100 then return false; end if;
  end loop;
  if btrim(m->>'id')='' or btrim(m->>'name')='' or btrim(m->>'unit')='' or m->>'source' not in ('certificate','language','volunteer','overseas','activity','career','education','award','training') or m->>'aggregation' not in ('count','sum','max','average','months') then return false; end if;
  foreach k in array array['target','accepted'] loop
   if not(m?k) or jsonb_typeof(m->k) not in ('number','null') then return false; end if;
   if jsonb_typeof(m->k)='number' and ((m->>k)::numeric<0 or (m->>k)::numeric>1000000) then return false; end if;
  end loop;
 end loop;
 if exists(select 1 from jsonb_array_elements(p) as items(value) group by items.value->>'id' having count(*)>1) or exists(select 1 from jsonb_array_elements(p) as items(value) group by btrim(items.value->>'name') having count(*)>1) then return false; end if;
 return true;
exception when others then return false;
end $$;
alter table public.career_drafts add constraint career_valid check(career_private.valid_career(career));
alter table public.career_criteria_versions add constraint metrics_valid check(career_private.valid_metrics(criteria->'metrics'));

-- Writes go through small guarded RPCs, not a grant to immutable tables.
-- Definer functions stay outside the exposed public schema; each checks auth.uid().
create function career_private.save_draft(p_career jsonb,p_expected_revision integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();r integer;begin
 if uid is null or not exists(select 1 from public.career_memberships where user_id=uid and role='student' and active) then raise exception 'not_authorized' using errcode='42501';end if;
 if not career_private.valid_career(p_career) then raise exception 'invalid_career' using errcode='22023';end if;
 if exists(select 1 from jsonb_array_elements(p_career->'entries') e where (e->>'ongoing')::boolean and (e->>'start')::date>(now() at time zone 'Asia/Seoul')::date) then raise exception 'invalid_ongoing_date' using errcode='22023';end if;
 if p_expected_revision is null or p_expected_revision<0 then raise exception 'invalid_revision' using errcode='22023';end if;
 insert into public.career_drafts(owner_id,career,revision) values(uid,p_career,0) on conflict(owner_id) do nothing;
 update public.career_drafts set career=p_career,revision=revision+1,updated_at=now() where owner_id=uid and revision=p_expected_revision returning revision into r;
 if r is null then raise exception 'revision_conflict' using errcode='40001';end if;
 return jsonb_build_object('revision',r);
end $$;
create function public.career_save_draft(p_career jsonb,p_expected_revision integer) returns jsonb language sql security invoker set search_path='' as $$select career_private.save_draft(p_career,p_expected_revision)$$;

create function career_private.publish_criteria(p_metrics jsonb,p_expected_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();dept uuid;old_id uuid;new_id uuid:=gen_random_uuid();begin
 select department_id into dept from public.career_memberships where user_id=uid and role='teacher' and active;
 if uid is null or dept is null then raise exception 'not_authorized' using errcode='42501';end if;
 if not career_private.valid_metrics(p_metrics) then raise exception 'invalid_metrics' using errcode='22023';end if;
 perform 1 from public.career_departments where id=dept for update;
 select id into old_id from public.career_criteria_versions where department_id=dept order by version_no desc limit 1;
 if old_id is distinct from p_expected_id then raise exception 'criteria_conflict' using errcode='40001';end if;
 insert into public.career_criteria_versions(id,department_id,criteria,created_by) values(new_id,dept,jsonb_build_object('version',new_id,'scope',jsonb_build_object('grade',null,'airline',null),'metrics',p_metrics),uid);
 return new_id;
end $$;
create function public.career_publish_criteria(p_metrics jsonb,p_expected_id uuid) returns uuid language sql security invoker set search_path='' as $$select career_private.publish_criteria(p_metrics,p_expected_id)$$;

create function career_private.submit_snapshot(p_semester text,p_consent boolean,p_request_id uuid,p_expected_revision integer,p_expected_criteria uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();dept uuid;draft public.career_drafts;criteria_row public.career_criteria_versions;existing public.career_submissions;new_id uuid;begin
 select department_id into dept from public.career_memberships where user_id=uid and role='student' and active;
 if uid is null or dept is null then raise exception 'not_authorized' using errcode='42501';end if;
 if p_consent is distinct from true or p_semester is null or p_semester !~ '^20[0-9]{2}-[12]$' or p_request_id is null then raise exception 'invalid_consent_or_semester' using errcode='22023';end if;
 -- Lock own draft, serializing save and duplicate submit without locking other students.
 select * into draft from public.career_drafts where owner_id=uid for update;
 if not found then raise exception 'draft_required' using errcode='22023';end if;
 select * into existing from public.career_submissions where owner_id=uid and request_id=p_request_id;
 if found then
  if existing.semester is distinct from p_semester or existing.source_revision is distinct from p_expected_revision or existing.criteria_id is distinct from p_expected_criteria then raise exception 'request_id_conflict' using errcode='22023';end if;
  return existing.id;
 end if;
 if draft.revision is distinct from p_expected_revision then raise exception 'revision_conflict' using errcode='40001';end if;
 if btrim(draft.career->'profile'->>'name')='' or btrim(draft.career->'profile'->>'studentId')='' then raise exception 'profile_required' using errcode='22023';end if;
 -- Same department lock as criteria publication: one consistent version at submit.
 perform 1 from public.career_departments where id=dept for update;
 select * into criteria_row from public.career_criteria_versions where department_id=dept order by version_no desc limit 1;
 if not found then raise exception 'criteria_required' using errcode='22023';end if;
 if criteria_row.id is distinct from p_expected_criteria then raise exception 'criteria_conflict' using errcode='40001';end if;
 insert into public.career_submissions(owner_id,department_id,request_id,semester,career,criteria_id,criteria,consent_at,source_revision)
 values(uid,dept,p_request_id,p_semester,draft.career||jsonb_build_object('asOf',to_char(now() at time zone 'Asia/Seoul','YYYY-MM-DD')),criteria_row.id,criteria_row.criteria,now(),draft.revision) returning id into new_id;
 return new_id;
end $$;
create function public.career_submit_snapshot(p_semester text,p_consent boolean,p_request_id uuid,p_expected_revision integer,p_expected_criteria uuid) returns uuid language sql security invoker set search_path='' as $$select career_private.submit_snapshot(p_semester,p_consent,p_request_id,p_expected_revision,p_expected_criteria)$$;

revoke execute on all functions in schema career_private from public,anon,authenticated;
grant execute on function career_private.save_draft(jsonb,integer),career_private.publish_criteria(jsonb,uuid),career_private.submit_snapshot(text,boolean,uuid,integer,uuid) to authenticated;
revoke execute on function public.career_save_draft(jsonb,integer),public.career_publish_criteria(jsonb,uuid),public.career_submit_snapshot(text,boolean,uuid,integer,uuid) from public,anon;
grant execute on function public.career_save_draft(jsonb,integer),public.career_publish_criteria(jsonb,uuid),public.career_submit_snapshot(text,boolean,uuid,integer,uuid) to authenticated;
commit;
