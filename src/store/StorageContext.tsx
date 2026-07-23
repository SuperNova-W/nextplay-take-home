import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Task,
  TaskActivity,
  TaskComment,
  EditableTaskUpdates,
  TaskLabel,
  TaskStatus,
  TeamMember,
} from '../types';
import { initialLabels, initialMembers, initialTasks } from './mockData';
import {
  mapActivityRow,
  mapCommentRow,
  mapLabelRow,
  mapMemberRow,
  mapTaskRow,
  normalizeAssigneeIds,
  uniqueIds,
  type ActivityRow,
  type CommentRow,
  type LabelRow,
  type MemberRow,
  type TaskAssigneeRow,
  type TaskLabelRow,
  type TaskRow,
} from './mappers';

type MemberUpdates = Partial<Pick<TeamMember, 'name' | 'avatarColor'>>;
type LabelUpdates = Partial<Pick<TaskLabel, 'name' | 'color'>>;
export type WorkspaceAvailability =
  | 'loading'
  | 'sandbox-ready'
  | 'cloud-ready'
  | 'cloud-unavailable';

export interface WorkspaceStorage {
  tasks: Task[];
  members: TeamMember[];
  labels: TaskLabel[];
  comments: TaskComment[];
  activities: TaskActivity[];
  isOfflineSandbox: boolean;
  availability: WorkspaceAvailability;
  userEmail: string | null;
  isAnonymousUser: boolean;
  loading: boolean;
  error: string | null;

  addTask: (
    title: string,
    description?: string,
    priority?: Task['priority'],
    dueDate?: string,
    assigneeIds?: string | string[] | null,
    labelIds?: string[],
  ) => Promise<Task>;
  updateTask: (taskId: string, updates: EditableTaskUpdates) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  moveTask: (taskId: string, destinationStatus: TaskStatus) => Promise<void>;

  addMember: (name: string, avatarColor: string) => Promise<TeamMember>;
  updateMember: (memberId: string, updates: MemberUpdates) => Promise<void>;
  deleteMember: (memberId: string) => Promise<void>;

  addLabel: (name: string, color: string) => Promise<TaskLabel>;
  updateLabel: (labelId: string, updates: LabelUpdates) => Promise<void>;
  deleteLabel: (labelId: string) => Promise<void>;

  addComment: (taskId: string, memberId: string | null, content: string) => Promise<TaskComment>;
  getCommentsForTask: (taskId: string) => TaskComment[];
  getActivitiesForTask: (taskId: string) => TaskActivity[];

  clearError: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetSandbox: () => void;
}

interface LocalSnapshot {
  tasks: Task[];
  members: TeamMember[];
  labels: TaskLabel[];
  comments: TaskComment[];
  activities: TaskActivity[];
}

type PersistedLocalSnapshotV1 = LocalSnapshot & {
  version: typeof LOCAL_SNAPSHOT_VERSION;
};

interface ActivityDraft {
  actionType: TaskActivity['actionType'];
  details: string;
}

const LOCAL_SNAPSHOT_KEY = 'np_workspace_snapshot';
const LOCAL_SNAPSHOT_VERSION = 1;
const LEGACY_LOCAL_KEYS = {
  tasks: 'np_tasks',
  members: 'np_members',
  labels: 'np_labels',
  comments: 'np_comments',
  activities: 'np_activities',
} as const;

const TASK_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'in_review', 'done'];
const TASK_PRIORITIES: Task['priority'][] = ['low', 'normal', 'high'];
const MAX_TASK_TITLE_LENGTH = 200;
const MAX_TASK_DESCRIPTION_LENGTH = 10_000;
const MAX_MEMBER_NAME_LENGTH = 80;
const MAX_LABEL_NAME_LENGTH = 60;
const MAX_COMMENT_LENGTH = 5_000;
const MAX_ACTIVITY_DETAILS_LENGTH = 900;
const ACTIVITY_REFRESH_WARNING_PREFIX = 'Activity history may be out of date:';
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isString = (value: unknown): value is string => typeof value === 'string';

function capActivityDetails(details: string): string {
  const characters = Array.from(details);
  if (characters.length <= MAX_ACTIVITY_DETAILS_LENGTH) return details;
  return `${characters.slice(0, MAX_ACTIVITY_DETAILS_LENGTH - 1).join('')}...`;
}

function assertColor(value: string, fieldName: string): void {
  if (!HEX_COLOR_PATTERN.test(value)) {
    throw new Error(`${fieldName} must be a six-digit hex color`);
  }
}

function hasName(
  collection: readonly { id: string; name: string }[],
  name: string,
  exceptId?: string,
): boolean {
  return collection.some(
    (item) =>
      item.id !== exceptId &&
      item.name.localeCompare(name, undefined, { sensitivity: 'accent' }) === 0,
  );
}

function makeLocalId(prefix: string): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  return uuid ? `${prefix}-${uuid}` : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function normalizeStoredTask(value: unknown): Task | null {
  if (
    !isRecord(value) ||
    !isString(value.id) ||
    !isString(value.title) ||
    !isString(value.status) ||
    !TASK_STATUSES.includes(value.status as TaskStatus) ||
    !isString(value.priority) ||
    !TASK_PRIORITIES.includes(value.priority as Task['priority']) ||
    !isString(value.createdAt)
  ) {
    return null;
  }

  const assigneeIds = Array.isArray(value.assigneeIds)
    ? uniqueIds(value.assigneeIds.filter(isString))
    : isString(value.assigneeId)
      ? [value.assigneeId]
      : [];

  return {
    id: value.id,
    title: value.title,
    description: isString(value.description) ? value.description : '',
    status: value.status as TaskStatus,
    priority: value.priority as Task['priority'],
    dueDate: isString(value.dueDate) && value.dueDate ? value.dueDate : undefined,
    assigneeIds,
    assigneeId: assigneeIds[0] ?? null,
    labels: Array.isArray(value.labels) ? uniqueIds(value.labels.filter(isString)) : [],
    userId: isString(value.userId) ? value.userId : 'sandbox-user-default',
    createdAt: value.createdAt,
  };
}

function normalizeStoredMember(value: unknown): TeamMember | null {
  if (!isRecord(value) || !isString(value.id) || !isString(value.name) || !isString(value.avatarColor)) {
    return null;
  }
  return {
    id: value.id,
    name: value.name,
    avatarColor: value.avatarColor,
    userId: isString(value.userId) ? value.userId : 'sandbox-user-default',
    createdAt: isString(value.createdAt) ? value.createdAt : undefined,
  };
}

function normalizeStoredLabel(value: unknown): TaskLabel | null {
  if (!isRecord(value) || !isString(value.id) || !isString(value.name) || !isString(value.color)) {
    return null;
  }
  return {
    id: value.id,
    name: value.name,
    color: value.color,
    userId: isString(value.userId) ? value.userId : 'sandbox-user-default',
    createdAt: isString(value.createdAt) ? value.createdAt : undefined,
  };
}

function initialLocalSnapshot(): LocalSnapshot {
  return {
    tasks: initialTasks.map((task) => normalizeStoredTask(task)).filter((task): task is Task => task !== null),
    members: initialMembers
      .map((member) => normalizeStoredMember(member))
      .filter((member): member is TeamMember => member !== null),
    labels: initialLabels
      .map((label) => normalizeStoredLabel(label))
      .filter((label): label is TaskLabel => label !== null),
    comments: [],
    activities: [],
  };
}

function persistLocalSnapshot(snapshot: LocalSnapshot): void {
  const payload: PersistedLocalSnapshotV1 = {
    version: LOCAL_SNAPSHOT_VERSION,
    ...snapshot,
  };
  localStorage.setItem(LOCAL_SNAPSHOT_KEY, JSON.stringify(payload));
  Object.values(LEGACY_LOCAL_KEYS).forEach((key) => localStorage.removeItem(key));
}

function cleanCredential(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  if (
    !cleaned ||
    /^YOUR_SUPABASE_/i.test(cleaned) ||
    /^https?:\/\/your-project-ref\.supabase\.co\/?$/i.test(cleaned) ||
    /^sb_publishable_your_public_key$/i.test(cleaned)
  ) {
    return null;
  }
  return cleaned;
}

const SUPABASE_URL = cleanCredential(import.meta.env.VITE_SUPABASE_URL);
const SUPABASE_KEY =
  cleanCredential(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) ??
  cleanCredential(import.meta.env.VITE_SUPABASE_ANON_KEY);
const credentialsAbsent = !SUPABASE_URL && !SUPABASE_KEY;

let supabaseClient: SupabaseClient | null = null;
let supabaseConfigurationError: Error | null = null;

if (!credentialsAbsent) {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    supabaseConfigurationError = new Error(
      'Supabase is partially configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
    );
  } else {
    try {
      const parsedUrl = new URL(SUPABASE_URL);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('Unsupported URL protocol');
      supabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Unknown client configuration error';
      supabaseConfigurationError = new Error(`Invalid Supabase configuration: ${message}`);
    }
  }
}

function getErrorMessage(cause: unknown): string {
  if (cause instanceof Error) return cause.message;
  if (isRecord(cause) && isString(cause.message)) return cause.message;
  return String(cause);
}

interface RemoteWorkspaceSnapshot extends LocalSnapshot {
  userId: string;
  userEmail: string | null;
  isAnonymousUser: boolean;
}

let remoteBootstrapPromise: Promise<RemoteWorkspaceSnapshot> | null = null;

function configuredRemoteClient(): SupabaseClient {
  if (supabaseConfigurationError) throw supabaseConfigurationError;
  if (!supabaseClient) throw new Error('Supabase client is unavailable');
  return supabaseClient;
}

async function loadRemoteWorkspace(): Promise<RemoteWorkspaceSnapshot> {
  const client = configuredRemoteClient();
  const {
    data: { session },
    error: sessionError,
  } = await client.auth.getSession();
  if (sessionError) throw sessionError;

  let activeUser = session?.user ?? null;
  if (!activeUser) {
    const { data: authData, error: authError } = await client.auth.signInAnonymously();
    if (authError) throw authError;
    activeUser = authData.user;
  }

  if (!activeUser) {
    throw new Error('Anonymous authentication returned no user.');
  }

  const [
    membersResult,
    labelsResult,
    tasksResult,
    assigneesResult,
    taskLabelsResult,
    commentsResult,
    activitiesResult,
  ] = await Promise.all([
    client.from('members').select('*').order('name'),
    client.from('labels').select('*').order('name'),
    client.from('tasks').select('*').order('created_at', { ascending: false }),
    client.from('task_assignees').select('*'),
    client.from('task_labels').select('*'),
    client.from('comments').select('*').order('created_at'),
    client.from('activities').select('*').order('created_at', { ascending: false }),
  ]);

  const firstError = [
    membersResult.error,
    labelsResult.error,
    tasksResult.error,
    assigneesResult.error,
    taskLabelsResult.error,
    commentsResult.error,
    activitiesResult.error,
  ].find(Boolean);
  if (firstError) throw firstError;

  const assigneesByTask = new Map<string, string[]>();
  for (const relation of (assigneesResult.data ?? []) as TaskAssigneeRow[]) {
    assigneesByTask.set(relation.task_id, [
      ...(assigneesByTask.get(relation.task_id) ?? []),
      relation.member_id,
    ]);
  }

  const labelsByTask = new Map<string, string[]>();
  for (const relation of (taskLabelsResult.data ?? []) as TaskLabelRow[]) {
    labelsByTask.set(relation.task_id, [
      ...(labelsByTask.get(relation.task_id) ?? []),
      relation.label_id,
    ]);
  }

  return {
    userId: activeUser.id,
    userEmail: activeUser.email ?? null,
    isAnonymousUser: Boolean(activeUser.is_anonymous),
    members: ((membersResult.data ?? []) as MemberRow[]).map(mapMemberRow),
    labels: ((labelsResult.data ?? []) as LabelRow[]).map(mapLabelRow),
    tasks: ((tasksResult.data ?? []) as TaskRow[]).map((row) =>
      mapTaskRow(row, assigneesByTask.get(row.id), labelsByTask.get(row.id)),
    ),
    comments: ((commentsResult.data ?? []) as CommentRow[]).map(mapCommentRow),
    activities: ((activitiesResult.data ?? []) as ActivityRow[]).map(mapActivityRow),
  };
}

function sharedRemoteWorkspaceBootstrap(): Promise<RemoteWorkspaceSnapshot> {
  if (!remoteBootstrapPromise) {
    const inFlight = loadRemoteWorkspace();
    remoteBootstrapPromise = inFlight;
    const clearIfCurrent = () => {
      if (remoteBootstrapPromise === inFlight) remoteBootstrapPromise = null;
    };
    void inFlight.then(clearIfCurrent, clearIfCurrent);
  }
  return remoteBootstrapPromise;
}

function statusName(status: TaskStatus): string {
  if (status === 'todo') return 'To Do';
  if (status === 'in_progress') return 'In Progress';
  if (status === 'in_review') return 'In Review';
  return 'Done';
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((id) => rightSet.has(id));
}

function createAuditDrafts(
  current: Task,
  next: Task,
  updates: EditableTaskUpdates,
  members: readonly TeamMember[],
  labels: readonly TaskLabel[],
): ActivityDraft[] {
  const drafts: ActivityDraft[] = [];

  if (current.status !== next.status) {
    drafts.push({
      actionType: 'status_change',
      details: `Moved from ${statusName(current.status)} → ${statusName(next.status)}`,
    });
  }

  const previousAssignees = normalizeAssigneeIds(current.assigneeIds ?? current.assigneeId);
  const nextAssignees = normalizeAssigneeIds(next.assigneeIds ?? next.assigneeId);
  if (!sameIds(previousAssignees, nextAssignees)) {
    const names = nextAssignees.map((id) => members.find((member) => member.id === id)?.name ?? 'Unknown');
    drafts.push({
      actionType: 'assign',
      details: names.length ? `Assigned to ${names.join(', ')}` : 'Removed all assignees',
    });
  }

  const previousLabels = uniqueIds(current.labels);
  const nextLabels = uniqueIds(next.labels);
  if (!sameIds(previousLabels, nextLabels)) {
    const names = nextLabels.map((id) => labels.find((label) => label.id === id)?.name ?? 'Unknown');
    drafts.push({
      actionType: 'label',
      details: names.length ? `Updated labels: ${names.join(', ')}` : 'Removed all labels',
    });
  }

  const editedFields = Object.keys(updates).filter(
    (field) => !['status', 'assigneeId', 'assigneeIds', 'labels'].includes(field),
  );
  if (editedFields.length === 1) {
    const field = editedFields[0];
    if (field === 'title') drafts.push({ actionType: 'edit', details: `Renamed task to "${next.title}"` });
    if (field === 'description') drafts.push({ actionType: 'edit', details: 'Updated description' });
    if (field === 'priority') {
      drafts.push({ actionType: 'edit', details: `Changed priority to ${next.priority}` });
    }
    if (field === 'dueDate') {
      drafts.push({
        actionType: 'edit',
        details: next.dueDate ? `Set due date to ${next.dueDate}` : 'Removed due date',
      });
    }
  } else if (editedFields.length > 1) {
    drafts.push({ actionType: 'edit', details: 'Updated task details' });
  }

  return drafts;
}

const StorageContext = createContext<WorkspaceStorage | undefined>(undefined);

export const StorageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [labels, setLabels] = useState<TaskLabel[]>([]);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [activities, setActivities] = useState<TaskActivity[]>([]);
  const [isOfflineSandbox, setIsOfflineSandbox] = useState(false);
  const [availability, setAvailability] = useState<WorkspaceAvailability>('loading');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState('sandbox-user-default');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAnonymousUser, setIsAnonymousUser] = useState(true);
  const snapshotRef = useRef<LocalSnapshot>(initialLocalSnapshot());
  const tasksRef = useRef<Task[]>([]);
  const taskWriteQueuesRef = useRef<Map<string, Promise<void>>>(new Map());
  const availabilityRef = useRef<WorkspaceAvailability>(availability);

  useEffect(() => {
    availabilityRef.current = availability;
  }, [availability]);

  function applySnapshot(snapshot: LocalSnapshot): void {
    snapshotRef.current = snapshot;
    tasksRef.current = snapshot.tasks;
    setTasks(snapshot.tasks);
    setMembers(snapshot.members);
    setLabels(snapshot.labels);
    setComments(snapshot.comments);
    setActivities(snapshot.activities);
  }

  function commitTasks(transform: (current: Task[]) => Task[]): void {
    const nextTasks = transform(tasksRef.current);
    tasksRef.current = nextTasks;
    setTasks(nextTasks);
  }

  function applyRemoteSnapshot(snapshot: RemoteWorkspaceSnapshot): void {
    setUserId(snapshot.userId);
    setUserEmail(snapshot.userEmail);
    setIsAnonymousUser(snapshot.isAnonymousUser);
    setIsOfflineSandbox(false);
    setAvailability('cloud-ready');
    setMembers(snapshot.members);
    setLabels(snapshot.labels);
    tasksRef.current = snapshot.tasks;
    setTasks(snapshot.tasks);
    setComments(snapshot.comments);
    setActivities(snapshot.activities);
  }

  function clearRemoteWorkspace(): void {
    setUserId('sandbox-user-default');
    setUserEmail(null);
    setIsAnonymousUser(true);
    setIsOfflineSandbox(false);
    setTasks([]);
    tasksRef.current = [];
    setMembers([]);
    setLabels([]);
    setComments([]);
    setActivities([]);
  }

  async function enqueueTaskWrite<T>(taskId: string, write: () => Promise<T>): Promise<T> {
    const previous = taskWriteQueuesRef.current.get(taskId) ?? Promise.resolve();
    const result = previous.then(write);
    const tail = result.then(
      () => undefined,
      () => undefined,
    );
    taskWriteQueuesRef.current.set(taskId, tail);
    void tail.then(() => {
      if (taskWriteQueuesRef.current.get(taskId) === tail) {
        taskWriteQueuesRef.current.delete(taskId);
      }
    });
    return result;
  }

  async function runOperation<T>(label: string, operation: () => Promise<T> | T): Promise<T> {
    setError(null);
    try {
      if (availabilityRef.current === 'loading') {
        throw new Error('Workspace is still loading.');
      }
      if (availabilityRef.current === 'cloud-unavailable') {
        throw new Error('Cloud workspace is unavailable. Retry cloud sync before making changes.');
      }
      return await operation();
    } catch (cause) {
      const message = getErrorMessage(cause);
      setError(`${label}: ${message}`);
      if (cause instanceof Error) throw cause;
      const failure = new Error(message);
      if (isRecord(cause)) Object.assign(failure, cause);
      throw failure;
    }
  }

  useEffect(() => {
    let active = true;

    const bootstrapWorkspace = async () => {
      setLoading(true);
      setError(null);
      setAvailability('loading');

      if (credentialsAbsent) {
        if (active) {
          clearRemoteWorkspace();
          setAvailability('cloud-unavailable');
          setError('Supabase credentials are required before the guest workspace can start.');
          setLoading(false);
        }
        return;
      }

      try {
        const remoteSnapshot = await sharedRemoteWorkspaceBootstrap();

        if (!active) return;
        applyRemoteSnapshot(remoteSnapshot);
      } catch (cause) {
        if (active) {
          clearRemoteWorkspace();
          setAvailability('cloud-unavailable');
          setError(`Supabase workspace failed to load: ${getErrorMessage(cause)}`);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void bootstrapWorkspace();
    return () => {
      active = false;
    };
  }, []);

  const refreshRemoteActivities = async (): Promise<void> => {
    const { data, error: activityError } = await configuredRemoteClient()
      .from('activities')
      .select('*')
      .order('created_at', { ascending: false });
    if (activityError) throw activityError;
    setActivities(((data ?? []) as ActivityRow[]).map(mapActivityRow));
  };

  const safelyRefreshRemoteActivities = async (): Promise<void> => {
    try {
      await refreshRemoteActivities();
    } catch (cause) {
      setError(`${ACTIVITY_REFRESH_WARNING_PREFIX} ${getErrorMessage(cause)}`);
    }
  };

  const makeLocalActivities = (taskId: string, drafts: readonly ActivityDraft[]): TaskActivity[] =>
    drafts.map((draft) => ({
      id: makeLocalId('act'),
      taskId,
      actionType: draft.actionType,
      details: capActivityDetails(draft.details),
      userId,
      createdAt: new Date().toISOString(),
    }));

  const addTask: WorkspaceStorage['addTask'] = async (
    title,
    description = '',
    priority = 'normal',
    dueDate = '',
    requestedAssignees = null,
    requestedLabels = [],
  ) =>
    runOperation('Unable to create task', async () => {
      const normalizedTitle = title.trim();
      if (!normalizedTitle) throw new Error('Title is required');
      if (normalizedTitle.length > MAX_TASK_TITLE_LENGTH) {
        throw new Error(`Title must be ${MAX_TASK_TITLE_LENGTH} characters or fewer`);
      }
      if (description.length > MAX_TASK_DESCRIPTION_LENGTH) {
        throw new Error(
          `Description must be ${MAX_TASK_DESCRIPTION_LENGTH.toLocaleString()} characters or fewer`,
        );
      }
      const assigneeIds = normalizeAssigneeIds(requestedAssignees);
      const labelIds = uniqueIds(requestedLabels);

      if (isOfflineSandbox) {
        const currentSnapshot = snapshotRef.current;
        const mappedTask: Task = {
          id: makeLocalId('t'),
          title: normalizedTitle,
          description,
          status: 'todo',
          priority,
          dueDate: dueDate || undefined,
          assigneeIds,
          assigneeId: assigneeIds[0] ?? null,
          labels: labelIds,
          userId,
          createdAt: new Date().toISOString(),
        };
        const newActivities = makeLocalActivities(mappedTask.id, [
          { actionType: 'create', details: 'Task was created' },
        ]);
        const snapshot: LocalSnapshot = {
          ...currentSnapshot,
          tasks: [mappedTask, ...currentSnapshot.tasks],
          activities: [...newActivities, ...currentSnapshot.activities],
        };
        persistLocalSnapshot(snapshot);
        applySnapshot(snapshot);
        return mappedTask;
      }

      const { data, error: taskError } = await configuredRemoteClient()
        .rpc('create_task_with_relations', {
          p_title: normalizedTitle,
          p_description: description,
          p_priority: priority,
          p_due_date: dueDate || null,
          p_assignee_ids: assigneeIds,
          p_label_ids: labelIds,
        })
        .single();
      if (taskError) throw taskError;

      const row = data as TaskRow;
      const mappedTask = mapTaskRow(row, assigneeIds, labelIds);
      commitTasks((previous) => [mappedTask, ...previous]);
      void safelyRefreshRemoteActivities();
      return mappedTask;
    });

  const updateTask: WorkspaceStorage['updateTask'] = async (taskId, updates) =>
    runOperation('Unable to update task', () => {
      const performUpdate = async (): Promise<void> => {
        const taskSource = isOfflineSandbox ? snapshotRef.current.tasks : tasksRef.current;
        const current = taskSource.find((task) => task.id === taskId);
        if (!current) throw new Error('Task was not found');
        const normalizedUpdates: EditableTaskUpdates = {};
        if (updates.title !== undefined) {
          const normalizedTitle = updates.title.trim();
          if (!normalizedTitle) throw new Error('Title is required');
          if (normalizedTitle.length > MAX_TASK_TITLE_LENGTH) {
            throw new Error(`Title must be ${MAX_TASK_TITLE_LENGTH} characters or fewer`);
          }
          normalizedUpdates.title = normalizedTitle;
        }
        if (updates.description !== undefined) {
          if (updates.description.length > MAX_TASK_DESCRIPTION_LENGTH) {
            throw new Error(
              `Description must be ${MAX_TASK_DESCRIPTION_LENGTH.toLocaleString()} characters or fewer`,
            );
          }
          normalizedUpdates.description = updates.description;
        }
        if (updates.status !== undefined) normalizedUpdates.status = updates.status;
        if (updates.priority !== undefined) normalizedUpdates.priority = updates.priority;
        if ('dueDate' in updates) {
          normalizedUpdates.dueDate = updates.dueDate || undefined;
        }
        if (updates.assigneeIds !== undefined) {
          normalizedUpdates.assigneeIds = uniqueIds(updates.assigneeIds);
        }
        if (updates.assigneeId !== undefined) normalizedUpdates.assigneeId = updates.assigneeId;
        if (updates.labels !== undefined) normalizedUpdates.labels = uniqueIds(updates.labels);

        const previousAssignees = normalizeAssigneeIds(current.assigneeIds ?? current.assigneeId);
        const nextAssignees =
          normalizedUpdates.assigneeIds !== undefined
            ? normalizeAssigneeIds(normalizedUpdates.assigneeIds)
            : normalizedUpdates.assigneeId !== undefined
              ? normalizeAssigneeIds(normalizedUpdates.assigneeId)
              : previousAssignees;
        const previousLabels = uniqueIds(current.labels);
        const nextLabels =
          normalizedUpdates.labels !== undefined
            ? uniqueIds(normalizedUpdates.labels)
            : previousLabels;
        const nextTask: Task = {
          ...current,
          title: normalizedUpdates.title ?? current.title,
          description:
            normalizedUpdates.description !== undefined
              ? normalizedUpdates.description
              : current.description,
          status: normalizedUpdates.status ?? current.status,
          priority: normalizedUpdates.priority ?? current.priority,
          dueDate:
            'dueDate' in normalizedUpdates ? normalizedUpdates.dueDate : current.dueDate,
          assigneeIds: nextAssignees,
          assigneeId: nextAssignees[0] ?? null,
          labels: nextLabels,
        };
        const auditMembers = isOfflineSandbox ? snapshotRef.current.members : members;
        const auditLabels = isOfflineSandbox ? snapshotRef.current.labels : labels;
        const auditDrafts = createAuditDrafts(
          current,
          nextTask,
          normalizedUpdates,
          auditMembers,
          auditLabels,
        );

        if (isOfflineSandbox) {
          const currentSnapshot = snapshotRef.current;
          const newActivities = makeLocalActivities(taskId, auditDrafts);
          const snapshot: LocalSnapshot = {
            ...currentSnapshot,
            tasks: currentSnapshot.tasks.map((task) => (task.id === taskId ? nextTask : task)),
            activities: [...newActivities, ...currentSnapshot.activities],
          };
          persistLocalSnapshot(snapshot);
          applySnapshot(snapshot);
          return;
        }

        const { data, error: taskError } = await configuredRemoteClient()
          .rpc('update_task_with_relations', {
            p_task_id: taskId,
            p_title: nextTask.title,
            p_description: nextTask.description ?? '',
            p_status: nextTask.status,
            p_priority: nextTask.priority,
            p_due_date: nextTask.dueDate || null,
            p_replace_assignees:
              normalizedUpdates.assigneeIds !== undefined ||
              normalizedUpdates.assigneeId !== undefined,
            p_assignee_ids: nextAssignees,
            p_replace_labels: normalizedUpdates.labels !== undefined,
            p_label_ids: nextLabels,
            p_activity_drafts: auditDrafts.map((draft) => ({
              action_type: draft.actionType,
              details: capActivityDetails(draft.details),
            })),
          })
          .single();
        if (taskError) throw taskError;

        const mappedTask = mapTaskRow(data as TaskRow, nextAssignees, nextLabels);
        commitTasks((previous) =>
          previous.map((task) => (task.id === taskId ? mappedTask : task)),
        );
        void safelyRefreshRemoteActivities();
      };

      return isOfflineSandbox ? performUpdate() : enqueueTaskWrite(taskId, performUpdate);
    });

  const moveTask: WorkspaceStorage['moveTask'] = async (taskId, destinationStatus) => {
    const taskSource = isOfflineSandbox ? snapshotRef.current.tasks : tasksRef.current;
    const task = taskSource.find((candidate) => candidate.id === taskId);
    if (!task) {
      return runOperation('Unable to move task', () => {
        throw new Error('Task was not found');
      });
    }
    await updateTask(taskId, { status: destinationStatus });
  };

  const deleteTask: WorkspaceStorage['deleteTask'] = async (taskId) =>
    runOperation('Unable to delete task', async () => {
      if (isOfflineSandbox) {
        const currentSnapshot = snapshotRef.current;
        const snapshot: LocalSnapshot = {
          ...currentSnapshot,
          tasks: currentSnapshot.tasks.filter((task) => task.id !== taskId),
          comments: currentSnapshot.comments.filter((comment) => comment.taskId !== taskId),
          activities: currentSnapshot.activities.filter((activity) => activity.taskId !== taskId),
        };
        persistLocalSnapshot(snapshot);
        applySnapshot(snapshot);
        return;
      }

      await enqueueTaskWrite(taskId, async () => {
        const { error: taskError } = await configuredRemoteClient()
          .from('tasks')
          .delete()
          .eq('id', taskId)
          .select('id')
          .single();
        if (taskError) throw taskError;
        commitTasks((previous) => previous.filter((task) => task.id !== taskId));
        setComments((previous) => previous.filter((comment) => comment.taskId !== taskId));
        setActivities((previous) => previous.filter((activity) => activity.taskId !== taskId));
      });
    });

  const addMember: WorkspaceStorage['addMember'] = async (name, avatarColor) =>
    runOperation('Unable to add team member', async () => {
      const normalizedName = name.trim();
      if (!normalizedName) throw new Error('Name is required');
      if (normalizedName.length > MAX_MEMBER_NAME_LENGTH) {
        throw new Error(`Name must be ${MAX_MEMBER_NAME_LENGTH} characters or fewer`);
      }
      const memberSource = isOfflineSandbox ? snapshotRef.current.members : members;
      if (hasName(memberSource, normalizedName)) {
        throw new Error('A teammate with this name already exists');
      }
      assertColor(avatarColor, 'Avatar color');

      if (isOfflineSandbox) {
        const currentSnapshot = snapshotRef.current;
        const member: TeamMember = {
          id: makeLocalId('m'),
          name: normalizedName,
          avatarColor,
          userId,
          createdAt: new Date().toISOString(),
        };
        const snapshot = {
          ...currentSnapshot,
          members: [...currentSnapshot.members, member].sort((left, right) =>
            left.name.localeCompare(right.name),
          ),
        };
        persistLocalSnapshot(snapshot);
        applySnapshot(snapshot);
        return member;
      }

      const { data, error: memberError } = await configuredRemoteClient()
        .from('members')
        .insert([{ name: normalizedName, avatar_color: avatarColor, user_id: userId }])
        .select('*')
        .single();
      if (memberError) throw memberError;
      const member = mapMemberRow(data as MemberRow);
      setMembers((previous) =>
        [...previous, member].sort((left, right) => left.name.localeCompare(right.name)),
      );
      return member;
    });

  const updateMember: WorkspaceStorage['updateMember'] = async (memberId, updates) =>
    runOperation('Unable to update team member', async () => {
      const memberSource = isOfflineSandbox ? snapshotRef.current.members : members;
      const current = memberSource.find((member) => member.id === memberId);
      if (!current) throw new Error('Team member was not found');
      const nextMember = {
        ...current,
        ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
        ...(updates.avatarColor !== undefined ? { avatarColor: updates.avatarColor } : {}),
      };
      if (!nextMember.name) throw new Error('Name is required');
      if (nextMember.name.length > MAX_MEMBER_NAME_LENGTH) {
        throw new Error(`Name must be ${MAX_MEMBER_NAME_LENGTH} characters or fewer`);
      }
      if (hasName(memberSource, nextMember.name, memberId)) {
        throw new Error('A teammate with this name already exists');
      }
      assertColor(nextMember.avatarColor, 'Avatar color');

      if (isOfflineSandbox) {
        const currentSnapshot = snapshotRef.current;
        const snapshot = {
          ...currentSnapshot,
          members: currentSnapshot.members
            .map((member) => (member.id === memberId ? nextMember : member))
            .sort((left, right) => left.name.localeCompare(right.name)),
        };
        persistLocalSnapshot(snapshot);
        applySnapshot(snapshot);
        return;
      }

      const dbUpdates: Record<string, string> = {};
      if (updates.name !== undefined) dbUpdates.name = nextMember.name;
      if (updates.avatarColor !== undefined) dbUpdates.avatar_color = nextMember.avatarColor;
      if (!Object.keys(dbUpdates).length) return;
      const { error: memberError } = await configuredRemoteClient()
        .from('members')
        .update(dbUpdates)
        .eq('id', memberId)
        .select('id')
        .single();
      if (memberError) throw memberError;
      setMembers((previous) =>
        previous
          .map((member) => (member.id === memberId ? nextMember : member))
          .sort((left, right) => left.name.localeCompare(right.name)),
      );
    });

  const deleteMember: WorkspaceStorage['deleteMember'] = async (memberId) =>
    runOperation('Unable to delete team member', async () => {
      const removeMemberFromTask = (task: Task): Task => {
        const remaining = normalizeAssigneeIds(task.assigneeIds ?? task.assigneeId).filter(
          (id) => id !== memberId,
        );
        return { ...task, assigneeIds: remaining, assigneeId: remaining[0] ?? null };
      };

      if (isOfflineSandbox) {
        const currentSnapshot = snapshotRef.current;
        const snapshot = {
          ...currentSnapshot,
          tasks: currentSnapshot.tasks.map(removeMemberFromTask),
          members: currentSnapshot.members.filter((member) => member.id !== memberId),
        };
        persistLocalSnapshot(snapshot);
        applySnapshot(snapshot);
        return;
      }

      const { error: memberError } = await configuredRemoteClient()
        .from('members')
        .delete()
        .eq('id', memberId)
        .select('id')
        .single();
      if (memberError) throw memberError;
      setMembers((previous) => previous.filter((member) => member.id !== memberId));
      commitTasks((previous) => previous.map(removeMemberFromTask));
    });

  const addLabel: WorkspaceStorage['addLabel'] = async (name, color) =>
    runOperation('Unable to add label', async () => {
      const normalizedName = name.trim();
      if (!normalizedName) throw new Error('Label name is required');
      if (normalizedName.length > MAX_LABEL_NAME_LENGTH) {
        throw new Error(`Label name must be ${MAX_LABEL_NAME_LENGTH} characters or fewer`);
      }
      const labelSource = isOfflineSandbox ? snapshotRef.current.labels : labels;
      if (hasName(labelSource, normalizedName)) {
        throw new Error('A label with this name already exists');
      }
      assertColor(color, 'Label color');

      if (isOfflineSandbox) {
        const currentSnapshot = snapshotRef.current;
        const label: TaskLabel = {
          id: makeLocalId('l'),
          name: normalizedName,
          color,
          userId,
          createdAt: new Date().toISOString(),
        };
        const snapshot = {
          ...currentSnapshot,
          labels: [...currentSnapshot.labels, label].sort((left, right) =>
            left.name.localeCompare(right.name),
          ),
        };
        persistLocalSnapshot(snapshot);
        applySnapshot(snapshot);
        return label;
      }

      const { data, error: labelError } = await configuredRemoteClient()
        .from('labels')
        .insert([{ name: normalizedName, color, user_id: userId }])
        .select('*')
        .single();
      if (labelError) throw labelError;
      const label = mapLabelRow(data as LabelRow);
      setLabels((previous) =>
        [...previous, label].sort((left, right) => left.name.localeCompare(right.name)),
      );
      return label;
    });

  const updateLabel: WorkspaceStorage['updateLabel'] = async (labelId, updates) =>
    runOperation('Unable to update label', async () => {
      const labelSource = isOfflineSandbox ? snapshotRef.current.labels : labels;
      const current = labelSource.find((label) => label.id === labelId);
      if (!current) throw new Error('Label was not found');
      const nextLabel = {
        ...current,
        ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
        ...(updates.color !== undefined ? { color: updates.color } : {}),
      };
      if (!nextLabel.name) throw new Error('Label name is required');
      if (nextLabel.name.length > MAX_LABEL_NAME_LENGTH) {
        throw new Error(`Label name must be ${MAX_LABEL_NAME_LENGTH} characters or fewer`);
      }
      if (hasName(labelSource, nextLabel.name, labelId)) {
        throw new Error('A label with this name already exists');
      }
      assertColor(nextLabel.color, 'Label color');

      if (isOfflineSandbox) {
        const currentSnapshot = snapshotRef.current;
        const snapshot = {
          ...currentSnapshot,
          labels: currentSnapshot.labels
            .map((label) => (label.id === labelId ? nextLabel : label))
            .sort((left, right) => left.name.localeCompare(right.name)),
        };
        persistLocalSnapshot(snapshot);
        applySnapshot(snapshot);
        return;
      }

      const dbUpdates: Record<string, string> = {};
      if (updates.name !== undefined) dbUpdates.name = nextLabel.name;
      if (updates.color !== undefined) dbUpdates.color = nextLabel.color;
      if (!Object.keys(dbUpdates).length) return;
      const { error: labelError } = await configuredRemoteClient()
        .from('labels')
        .update(dbUpdates)
        .eq('id', labelId)
        .select('id')
        .single();
      if (labelError) throw labelError;
      setLabels((previous) =>
        previous
          .map((label) => (label.id === labelId ? nextLabel : label))
          .sort((left, right) => left.name.localeCompare(right.name)),
      );
    });

  const deleteLabel: WorkspaceStorage['deleteLabel'] = async (labelId) =>
    runOperation('Unable to delete label', async () => {
      const removeLabelFromTask = (task: Task): Task => ({
        ...task,
        labels: uniqueIds(task.labels).filter((id) => id !== labelId),
      });

      if (isOfflineSandbox) {
        const currentSnapshot = snapshotRef.current;
        const snapshot = {
          ...currentSnapshot,
          tasks: currentSnapshot.tasks.map(removeLabelFromTask),
          labels: currentSnapshot.labels.filter((label) => label.id !== labelId),
        };
        persistLocalSnapshot(snapshot);
        applySnapshot(snapshot);
        return;
      }

      const { error: labelError } = await configuredRemoteClient()
        .from('labels')
        .delete()
        .eq('id', labelId)
        .select('id')
        .single();
      if (labelError) throw labelError;
      setLabels((previous) => previous.filter((label) => label.id !== labelId));
      commitTasks((previous) => previous.map(removeLabelFromTask));
    });

  const addComment: WorkspaceStorage['addComment'] = async (taskId, memberId, content) =>
    runOperation('Unable to add comment', async () => {
      const normalizedContent = content.trim();
      if (!normalizedContent) throw new Error('Comment cannot be empty');
      if (normalizedContent.length > MAX_COMMENT_LENGTH) {
        throw new Error(`Comment must be ${MAX_COMMENT_LENGTH.toLocaleString()} characters or fewer`);
      }
      const auditDraft: ActivityDraft = {
        actionType: 'comment',
        details: `Commented: "${normalizedContent.slice(0, 30)}${normalizedContent.length > 30 ? '...' : ''}"`,
      };

      if (isOfflineSandbox) {
        const currentSnapshot = snapshotRef.current;
        const comment: TaskComment = {
          id: makeLocalId('c'),
          taskId,
          memberId,
          content: normalizedContent,
          userId,
          createdAt: new Date().toISOString(),
        };
        const newActivities = makeLocalActivities(taskId, [auditDraft]);
        const snapshot = {
          ...currentSnapshot,
          comments: [...currentSnapshot.comments, comment],
          activities: [...newActivities, ...currentSnapshot.activities],
        };
        persistLocalSnapshot(snapshot);
        applySnapshot(snapshot);
        return comment;
      }

      const { data, error: commentError } = await configuredRemoteClient()
        .rpc('add_comment_with_activity', {
          p_task_id: taskId,
          p_member_id: memberId,
          p_content: normalizedContent,
        })
        .single();
      if (commentError) throw commentError;
      const comment = mapCommentRow(data as CommentRow);
      setComments((previous) => [...previous, comment]);
      void safelyRefreshRemoteActivities();
      return comment;
    });

  const getCommentsForTask = (taskId: string): TaskComment[] =>
    comments
      .filter((comment) => comment.taskId === taskId)
      .sort(
        (left, right) =>
          new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
      );

  const getActivitiesForTask = (taskId: string): TaskActivity[] =>
    activities
      .filter((activity) => activity.taskId === taskId)
      .sort(
        (left, right) =>
          new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
      );

  const resetSandbox = (): void => {
    if (!isOfflineSandbox) return;
    try {
      localStorage.removeItem(LOCAL_SNAPSHOT_KEY);
      Object.values(LEGACY_LOCAL_KEYS).forEach((key) => localStorage.removeItem(key));
      const snapshot = initialLocalSnapshot();
      persistLocalSnapshot(snapshot);
      applySnapshot(snapshot);
      setError(null);
    } catch (cause) {
      const failure = new Error(`Unable to reset local workspace: ${getErrorMessage(cause)}`);
      setError(failure.message);
      throw failure;
    }
  };

  const reloadRemoteWorkspace = async (): Promise<void> => {
    remoteBootstrapPromise = null;
    const remoteSnapshot = await sharedRemoteWorkspaceBootstrap();
    applyRemoteSnapshot(remoteSnapshot);
  };

  const signIn: WorkspaceStorage['signIn'] = async (email, password) => {
    setLoading(true);
    setError(null);
    try {
      const { error: authError } = await configuredRemoteClient().auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) throw authError;
      await reloadRemoteWorkspace();
    } catch (cause) {
      setError(`Unable to sign in: ${getErrorMessage(cause)}`);
      if (cause instanceof Error) throw cause;
      throw new Error(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  };

  const signUp: WorkspaceStorage['signUp'] = async (email, password) => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: authError } = await configuredRemoteClient().auth.signUp({
        email: email.trim(),
        password,
      });
      if (authError) throw authError;
      if (!data.session) {
        throw new Error('Account created. Check your email to confirm it, then sign in.');
      }
      await reloadRemoteWorkspace();
    } catch (cause) {
      setError(`Unable to create account: ${getErrorMessage(cause)}`);
      if (cause instanceof Error) throw cause;
      throw new Error(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  };

  const signOut: WorkspaceStorage['signOut'] = async () => {
    if (isOfflineSandbox) return;
    setLoading(true);
    setError(null);
    try {
      const { error: authError } = await configuredRemoteClient().auth.signOut();
      if (authError) throw authError;
      await reloadRemoteWorkspace();
    } catch (cause) {
      setError(`Unable to sign out: ${getErrorMessage(cause)}`);
      if (cause instanceof Error) throw cause;
      throw new Error(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  };

  return (
    <StorageContext.Provider
      value={{
        tasks,
        members,
        labels,
        comments,
        activities,
        isOfflineSandbox,
        availability,
        userEmail,
        isAnonymousUser,
        loading,
        error,
        addTask,
        updateTask,
        deleteTask,
        moveTask,
        addMember,
        updateMember,
        deleteMember,
        addLabel,
        updateLabel,
        deleteLabel,
        addComment,
        getCommentsForTask,
        getActivitiesForTask,
        clearError: () => setError(null),
        signIn,
        signUp,
        signOut,
        resetSandbox,
      }}
    >
      {children}
    </StorageContext.Provider>
  );
};

// The provider and its hook intentionally share this module as one public API.
// oxlint-disable-next-line react/only-export-components
export const useWorkspace = (): WorkspaceStorage => {
  const context = useContext(StorageContext);
  if (context === undefined) {
    throw new Error('useWorkspace must be used within a StorageProvider');
  }
  return context;
};
