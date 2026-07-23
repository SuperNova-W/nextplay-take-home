export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'done';
export type TaskPriority = 'low' | 'normal' | 'high';

export interface TeamMember {
  id: string;
  name: string;
  avatarColor: string; // Tailwind/CSS color property or hex
  userId?: string;
  createdAt?: string;
}

export interface TaskLabel {
  id: string;
  name: string;
  color: string; // hex or css color
  userId?: string;
  createdAt?: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  memberId: string | null; // null represents the creator themselves or system
  content: string;
  userId?: string;
  createdAt: string;
}

export interface TaskActivity {
  id: string;
  taskId: string;
  actionType: 'create' | 'status_change' | 'edit' | 'assign' | 'comment' | 'label';
  details: string; // readable e.g., "Moved from To Do to In Progress"
  userId?: string;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string; // YYYY-MM-DD format
  /**
   * All team members assigned to the task.
   *
   * `assigneeId` remains as a compatibility alias for the first assignee so
   * older UI and locally stored workspaces continue to work.
   */
  assigneeIds?: string[];
  assigneeId?: string | null;
  labels?: string[]; // Array of label IDs
  userId?: string;
  createdAt: string;
}

export type EditableTaskUpdates = Partial<
  Pick<
    Task,
    | 'title'
    | 'description'
    | 'status'
    | 'priority'
    | 'dueDate'
    | 'assigneeId'
    | 'assigneeIds'
    | 'labels'
  >
>;

export interface BoardStats {
  total: number;
  completed: number;
  inProgress: number;
  overdue: number;
}
