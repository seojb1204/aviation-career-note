-- Private unfinished input, never included in teacher queries or snapshots.
create table if not exists career_private.editing_drafts (
 owner_id uuid not null references auth.users(id),
 slot text not null default 'bulk' check(slot in ('bulk','single')),
 primary key(owner_id,slot),
 payload jsonb not null,
 version bigint not null default 1,
 updated_at timestamptz not null default now()
);
alter table career_private.editing_drafts enable row level security;
revoke all on career_private.editing_drafts from public,anon,authenticated;
