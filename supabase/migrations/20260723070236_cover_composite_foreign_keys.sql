-- Cover composite task-owner foreign keys (remote migration 20260723070236).
-- This keeps owner-scoped cascades and parent updates from scanning joins.

create index if not exists task_assignees_task_owner_idx
  on public.task_assignees (task_id, user_id);

create index if not exists task_labels_task_owner_idx
  on public.task_labels (task_id, user_id);
