-- Atomic browser write APIs (remote migration 20260723073541).
-- These remain subject to grants and RLS because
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
