-- Next Play Games Kanban: clean-slate Supabase schema.
-- This file is intentionally equivalent to the checked-in migration under
-- supabase/migrations so reviewers can inspect or run the complete schema.

create extension if not exists pgcrypto with schema extensions;

create table public.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  avatar_color text not null,
  created_at timestamptz not null default now(),
  constraint members_id_user_id_key unique (id, user_id),
  constraint members_name_length_check
    check (char_length(btrim(name)) between 1 and 80),
  constraint members_avatar_color_check
    check (avatar_color ~ '^#[0-9A-Fa-f]{6}$')
);

create table public.labels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  color text not null,
  created_at timestamptz not null default now(),
  constraint labels_id_user_id_key unique (id, user_id),
  constraint labels_name_length_check
    check (char_length(btrim(name)) between 1 and 60),
  constraint labels_color_check
    check (color ~ '^#[0-9A-Fa-f]{6}$')
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  description text not null default '',
  status text not null default 'todo',
  priority text not null default 'normal',
  due_date date,
  created_at timestamptz not null default now(),
  constraint tasks_id_user_id_key unique (id, user_id),
  constraint tasks_title_length_check
    check (char_length(btrim(title)) between 1 and 200),
  constraint tasks_description_length_check
    check (char_length(description) <= 10000),
  constraint tasks_status_check
    check (status in ('todo', 'in_progress', 'in_review', 'done')),
  constraint tasks_priority_check
    check (priority in ('low', 'normal', 'high'))
);

create table public.task_assignees (
  task_id uuid not null,
  member_id uuid not null,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (task_id, member_id),
  constraint task_assignees_task_owner_fk
    foreign key (task_id, user_id)
    references public.tasks (id, user_id)
    on delete cascade,
  constraint task_assignees_member_owner_fk
    foreign key (member_id, user_id)
    references public.members (id, user_id)
    on delete cascade
);

create table public.task_labels (
  task_id uuid not null,
  label_id uuid not null,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (task_id, label_id),
  constraint task_labels_task_owner_fk
    foreign key (task_id, user_id)
    references public.tasks (id, user_id)
    on delete cascade,
  constraint task_labels_label_owner_fk
    foreign key (label_id, user_id)
    references public.labels (id, user_id)
    on delete cascade
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  member_id uuid,
  user_id uuid not null default auth.uid(),
  content text not null,
  created_at timestamptz not null default now(),
  constraint comments_task_owner_fk
    foreign key (task_id, user_id)
    references public.tasks (id, user_id)
    on delete cascade,
  constraint comments_member_owner_fk
    foreign key (member_id, user_id)
    references public.members (id, user_id)
    on delete set null (member_id),
  constraint comments_content_length_check
    check (char_length(btrim(content)) between 1 and 5000)
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  user_id uuid not null default auth.uid(),
  action_type text not null,
  details text not null,
  created_at timestamptz not null default now(),
  constraint activities_task_owner_fk
    foreign key (task_id, user_id)
    references public.tasks (id, user_id)
    on delete cascade,
  constraint activities_action_type_check
    check (action_type in ('create', 'status_change', 'edit', 'assign', 'comment', 'label')),
  constraint activities_details_length_check
    check (char_length(btrim(details)) between 1 and 1000)
);

-- Per-user uniqueness and the indexes used by workspace, board, and FK paths.
create unique index members_user_name_key
  on public.members (user_id, lower(name));
create index members_user_created_idx
  on public.members (user_id, created_at);

create unique index labels_user_name_key
  on public.labels (user_id, lower(name));
create index labels_user_created_idx
  on public.labels (user_id, created_at);

create index tasks_user_created_idx
  on public.tasks (user_id, created_at desc);
create index tasks_user_status_idx
  on public.tasks (user_id, status);
create index tasks_user_due_date_idx
  on public.tasks (user_id, due_date)
  where due_date is not null;

create index task_assignees_member_owner_idx
  on public.task_assignees (member_id, user_id);
create index task_assignees_task_owner_idx
  on public.task_assignees (task_id, user_id);
create index task_assignees_user_task_idx
  on public.task_assignees (user_id, task_id);

create index task_labels_label_owner_idx
  on public.task_labels (label_id, user_id);
create index task_labels_task_owner_idx
  on public.task_labels (task_id, user_id);
create index task_labels_user_task_idx
  on public.task_labels (user_id, task_id);

create index comments_task_owner_created_idx
  on public.comments (task_id, user_id, created_at);
create index comments_member_owner_idx
  on public.comments (member_id, user_id)
  where member_id is not null;
create index comments_user_created_idx
  on public.comments (user_id, created_at);

create index activities_task_owner_created_idx
  on public.activities (task_id, user_id, created_at desc);
create index activities_user_created_idx
  on public.activities (user_id, created_at desc);

alter table public.members enable row level security;
alter table public.labels enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignees enable row level security;
alter table public.task_labels enable row level security;
alter table public.comments enable row level security;
alter table public.activities enable row level security;

-- Members
create policy members_select_own
  on public.members for select
  to authenticated
  using ((select auth.uid()) = user_id);
create policy members_insert_own
  on public.members for insert
  to authenticated
  with check ((select auth.uid()) = user_id);
create policy members_update_own
  on public.members for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy members_delete_own
  on public.members for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Labels
create policy labels_select_own
  on public.labels for select
  to authenticated
  using ((select auth.uid()) = user_id);
create policy labels_insert_own
  on public.labels for insert
  to authenticated
  with check ((select auth.uid()) = user_id);
create policy labels_update_own
  on public.labels for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy labels_delete_own
  on public.labels for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Tasks
create policy tasks_select_own
  on public.tasks for select
  to authenticated
  using ((select auth.uid()) = user_id);
create policy tasks_insert_own
  on public.tasks for insert
  to authenticated
  with check ((select auth.uid()) = user_id);
create policy tasks_update_own
  on public.tasks for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy tasks_delete_own
  on public.tasks for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Normalized task assignments
create policy task_assignees_select_own
  on public.task_assignees for select
  to authenticated
  using ((select auth.uid()) = user_id);
create policy task_assignees_insert_own
  on public.task_assignees for insert
  to authenticated
  with check ((select auth.uid()) = user_id);
create policy task_assignees_delete_own
  on public.task_assignees for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Normalized task labels
create policy task_labels_select_own
  on public.task_labels for select
  to authenticated
  using ((select auth.uid()) = user_id);
create policy task_labels_insert_own
  on public.task_labels for insert
  to authenticated
  with check ((select auth.uid()) = user_id);
create policy task_labels_delete_own
  on public.task_labels for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Comments
create policy comments_select_own
  on public.comments for select
  to authenticated
  using ((select auth.uid()) = user_id);
create policy comments_insert_own
  on public.comments for insert
  to authenticated
  with check ((select auth.uid()) = user_id);
create policy comments_update_own
  on public.comments for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy comments_delete_own
  on public.comments for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Activities are append-only to browser clients.
create policy activities_select_own
  on public.activities for select
  to authenticated
  using ((select auth.uid()) = user_id);
create policy activities_insert_own
  on public.activities for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- Explicit Data API access. RLS still decides which rows are visible.
revoke all on table
  public.members,
  public.labels,
  public.tasks,
  public.task_assignees,
  public.task_labels,
  public.comments,
  public.activities
from public, anon, authenticated;

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete
  on table public.members, public.labels, public.tasks, public.comments
  to authenticated;
grant select, insert, delete
  on table public.task_assignees, public.task_labels
  to authenticated;
grant select, insert
  on table public.activities
  to authenticated;

grant select, insert, update, delete
  on table
    public.members,
    public.labels,
    public.tasks,
    public.task_assignees,
    public.task_labels,
    public.comments,
    public.activities
  to service_role;

-- Functions are not browser APIs by default. Harden the helper reported by
-- the security advisor when it exists without making this clean-slate script
-- fail on projects where it is absent.
alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated;

-- Atomic browser write APIs. These remain subject to grants and RLS because
-- they are SECURITY INVOKER, and the empty search_path prevents object
-- shadowing. Each call is one Postgres transaction.
create or replace function public.create_task_with_relations(
  p_title text,
  p_description text,
  p_priority text,
  p_due_date date,
  p_assignee_ids uuid[],
  p_label_ids uuid[]
)
returns public.tasks
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_task public.tasks%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.tasks (
    user_id,
    title,
    description,
    status,
    priority,
    due_date
  )
  values (
    v_user_id,
    p_title,
    p_description,
    'todo',
    p_priority,
    p_due_date
  )
  returning * into v_task;

  insert into public.task_assignees (task_id, member_id, user_id)
  select distinct v_task.id, assignees.member_id, v_user_id
  from unnest(coalesce(p_assignee_ids, array[]::uuid[])) as assignees(member_id);

  insert into public.task_labels (task_id, label_id, user_id)
  select distinct v_task.id, task_labels.label_id, v_user_id
  from unnest(coalesce(p_label_ids, array[]::uuid[])) as task_labels(label_id);

  insert into public.activities (task_id, user_id, action_type, details)
  values (v_task.id, v_user_id, 'create', 'Task was created');

  return v_task;
end
$function$;

create or replace function public.update_task_with_relations(
  p_task_id uuid,
  p_title text,
  p_description text,
  p_status text,
  p_priority text,
  p_due_date date,
  p_replace_assignees boolean,
  p_assignee_ids uuid[],
  p_replace_labels boolean,
  p_label_ids uuid[],
  p_activity_drafts jsonb
)
returns public.tasks
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_task public.tasks%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if jsonb_typeof(coalesce(p_activity_drafts, '[]'::jsonb)) <> 'array' then
    raise exception 'Activity drafts must be a JSON array' using errcode = '22023';
  end if;

  update public.tasks
  set
    title = p_title,
    description = p_description,
    status = p_status,
    priority = p_priority,
    due_date = p_due_date
  where id = p_task_id
    and user_id = v_user_id
  returning * into v_task;

  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;

  if p_replace_assignees then
    delete from public.task_assignees
    where task_id = p_task_id
      and user_id = v_user_id;

    insert into public.task_assignees (task_id, member_id, user_id)
    select distinct p_task_id, assignees.member_id, v_user_id
    from unnest(coalesce(p_assignee_ids, array[]::uuid[])) as assignees(member_id);
  end if;

  if p_replace_labels then
    delete from public.task_labels
    where task_id = p_task_id
      and user_id = v_user_id;

    insert into public.task_labels (task_id, label_id, user_id)
    select distinct p_task_id, task_labels.label_id, v_user_id
    from unnest(coalesce(p_label_ids, array[]::uuid[])) as task_labels(label_id);
  end if;

  insert into public.activities (task_id, user_id, action_type, details)
  select
    p_task_id,
    v_user_id,
    draft.value ->> 'action_type',
    draft.value ->> 'details'
  from jsonb_array_elements(coalesce(p_activity_drafts, '[]'::jsonb)) as draft(value);

  return v_task;
end
$function$;

create or replace function public.add_comment_with_activity(
  p_task_id uuid,
  p_member_id uuid,
  p_content text
)
returns public.comments
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_comment public.comments%rowtype;
  v_activity_details text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.comments (task_id, member_id, user_id, content)
  values (p_task_id, p_member_id, v_user_id, p_content)
  returning * into v_comment;

  v_activity_details :=
    'Commented: "' ||
    left(p_content, 30) ||
    case when char_length(p_content) > 30 then '...' else '' end ||
    '"';

  insert into public.activities (task_id, user_id, action_type, details)
  values (p_task_id, v_user_id, 'comment', v_activity_details);

  return v_comment;
end
$function$;

revoke all on function public.create_task_with_relations(
  text,
  text,
  text,
  date,
  uuid[],
  uuid[]
) from public, anon, authenticated;
revoke all on function public.update_task_with_relations(
  uuid,
  text,
  text,
  text,
  text,
  date,
  boolean,
  uuid[],
  boolean,
  uuid[],
  jsonb
) from public, anon, authenticated;
revoke all on function public.add_comment_with_activity(
  uuid,
  uuid,
  text
) from public, anon, authenticated;

grant execute on function public.create_task_with_relations(
  text,
  text,
  text,
  date,
  uuid[],
  uuid[]
) to authenticated, service_role;
grant execute on function public.update_task_with_relations(
  uuid,
  text,
  text,
  text,
  text,
  date,
  boolean,
  uuid[],
  boolean,
  uuid[],
  jsonb
) to authenticated, service_role;
grant execute on function public.add_comment_with_activity(
  uuid,
  uuid,
  text
) to authenticated, service_role;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute
      'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end
$$;
