-- Next Play Games Kanban: clean-slate Supabase schema (remote migration 20260723065946).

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

create policy members_select_own on public.members for select to authenticated
  using ((select auth.uid()) = user_id);
create policy members_insert_own on public.members for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy members_update_own on public.members for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy members_delete_own on public.members for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy labels_select_own on public.labels for select to authenticated
  using ((select auth.uid()) = user_id);
create policy labels_insert_own on public.labels for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy labels_update_own on public.labels for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy labels_delete_own on public.labels for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy tasks_select_own on public.tasks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy tasks_insert_own on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy tasks_update_own on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy tasks_delete_own on public.tasks for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy task_assignees_select_own on public.task_assignees for select to authenticated
  using ((select auth.uid()) = user_id);
create policy task_assignees_insert_own on public.task_assignees for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy task_assignees_delete_own on public.task_assignees for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy task_labels_select_own on public.task_labels for select to authenticated
  using ((select auth.uid()) = user_id);
create policy task_labels_insert_own on public.task_labels for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy task_labels_delete_own on public.task_labels for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy comments_select_own on public.comments for select to authenticated
  using ((select auth.uid()) = user_id);
create policy comments_insert_own on public.comments for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy comments_update_own on public.comments for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy comments_delete_own on public.comments for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy activities_select_own on public.activities for select to authenticated
  using ((select auth.uid()) = user_id);
create policy activities_insert_own on public.activities for insert to authenticated
  with check ((select auth.uid()) = user_id);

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
grant select, insert on table public.activities to authenticated;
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

alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated;

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute
      'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end
$$;
