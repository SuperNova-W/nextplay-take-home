import type {
  Task,
  TaskActivity,
  TaskComment,
  TaskLabel,
  TaskPriority,
  TaskStatus,
  TeamMember,
} from '../types';

export interface MemberRow {
  id: string;
  name: string;
  avatar_color: string;
  user_id: string;
  created_at: string;
}

export interface LabelRow {
  id: string;
  name: string;
  color: string;
  user_id: string;
  created_at: string;
}

export interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  user_id: string;
  created_at: string;
}

export interface TaskAssigneeRow {
  task_id: string;
  member_id: string;
  user_id: string;
  created_at?: string;
}

export interface TaskLabelRow {
  task_id: string;
  label_id: string;
  user_id: string;
  created_at?: string;
}

export interface CommentRow {
  id: string;
  task_id: string;
  member_id: string | null;
  content: string;
  user_id: string;
  created_at: string;
}

export interface ActivityRow {
  id: string;
  task_id: string;
  action_type: TaskActivity['actionType'];
  details: string;
  user_id: string;
  created_at: string;
}

export interface TaskWriteInput {
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string | null;
  userId: string;
}

export function uniqueIds(ids: readonly string[] | null | undefined): string[] {
  return [...new Set((ids ?? []).filter((id): id is string => typeof id === 'string' && id.length > 0))];
}

export function normalizeAssigneeIds(
  assignees: string | readonly string[] | null | undefined,
): string[] {
  if (typeof assignees === 'string') return assignees ? [assignees] : [];
  return uniqueIds(assignees);
}

export function mapMemberRow(row: MemberRow): TeamMember {
  return {
    id: row.id,
    name: row.name,
    avatarColor: row.avatar_color,
    userId: row.user_id,
    createdAt: row.created_at,
  };
}

export function mapLabelRow(row: LabelRow): TaskLabel {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    userId: row.user_id,
    createdAt: row.created_at,
  };
}

export function mapTaskRow(
  row: TaskRow,
  assigneeIds: readonly string[] = [],
  labelIds: readonly string[] = [],
): Task {
  const normalizedAssigneeIds = uniqueIds(assigneeIds);

  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    status: row.status,
    priority: row.priority,
    dueDate: row.due_date ?? undefined,
    assigneeIds: normalizedAssigneeIds,
    assigneeId: normalizedAssigneeIds[0] ?? null,
    labels: uniqueIds(labelIds),
    userId: row.user_id,
    createdAt: row.created_at,
  };
}

export function mapCommentRow(row: CommentRow): TaskComment {
  return {
    id: row.id,
    taskId: row.task_id,
    memberId: row.member_id,
    content: row.content,
    userId: row.user_id,
    createdAt: row.created_at,
  };
}

export function mapActivityRow(row: ActivityRow): TaskActivity {
  return {
    id: row.id,
    taskId: row.task_id,
    actionType: row.action_type,
    details: row.details,
    userId: row.user_id,
    createdAt: row.created_at,
  };
}

export function toTaskWritePayload(input: TaskWriteInput) {
  return {
    title: input.title,
    description: input.description ?? '',
    status: input.status,
    priority: input.priority,
    due_date: input.dueDate || null,
    user_id: input.userId,
  };
}
