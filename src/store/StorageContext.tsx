import React, { createContext, useContext, useState, useEffect } from 'react';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Task, TeamMember, TaskLabel, TaskComment, TaskActivity, TaskStatus } from '../types';
import { initialMembers, initialLabels, initialTasks } from './mockData';

// Expose a clean, logical database API to our components.
interface WorkspaceStorage {
  tasks: Task[];
  members: TeamMember[];
  labels: TaskLabel[];
  comments: TaskComment[];
  activities: TaskActivity[];
  isOfflineSandbox: boolean;
  loading: boolean;
  error: string | null;
  
  // Tasks
  addTask: (title: string, description?: string, priority?: Task['priority'], dueDate?: string, assigneeId?: string | null, labels?: string[]) => Promise<void>;
  updateTask: (taskId: string, updates: Partial<Task>) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  moveTask: (taskId: string, destinationStatus: TaskStatus) => Promise<void>;

  // Members
  addMember: (name: string, avatarColor: string) => Promise<void>;

  // Labels
  addLabel: (name: string, color: string) => Promise<void>;

  // Discussion & History
  addComment: (taskId: string, memberId: string | null, content: string) => Promise<void>;
  getCommentsForTask: (taskId: string) => TaskComment[];
  getActivitiesForTask: (taskId: string) => TaskActivity[];
  
  // Quick reset to clean sandbox for testing
  resetSandbox: () => void;
}

const StorageContext = createContext<WorkspaceStorage | undefined>(undefined);

// Try to grab environment variables safely.
const SB_URL = import.meta.env.VITE_SUPABASE_URL;
const SB_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Check if credentials are set and not placeholder values
const hasValidCredentials = SB_URL && SB_KEY && SB_URL !== 'YOUR_SUPABASE_URL' && SB_KEY !== 'YOUR_SUPABASE_ANON_KEY';

let supabaseClient: SupabaseClient | null = null;
if (hasValidCredentials) {
  try {
    supabaseClient = createClient(SB_URL, SB_KEY);
  } catch (err) {
    console.warn('Failed to initialize Supabase client:', err);
  }
}

export const StorageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [labels, setLabels] = useState<TaskLabel[]>([]);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [activities, setActivities] = useState<TaskActivity[]>([]);
  
  const [isOfflineSandbox, setIsOfflineSandbox] = useState(!supabaseClient);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string>('sandbox-user-default');

  // Load database tables either from Supabase cloud or localStorage sandbox
  useEffect(() => {
    const bootstrapWorkspace = async () => {
      setLoading(true);
      setError(null);

      if (supabaseClient) {
        try {
          // 1. Guest Account Sign-in (Supabase Anonymous Auth)
          const { data: authData, error: authError } = await supabaseClient.auth.signInAnonymously();
          if (authError) throw authError;

          const activeUser = authData.user;
          if (!activeUser) throw new Error('No user returned from anonymous authentication');
          
          setUserId(activeUser.id);
          setIsOfflineSandbox(false);

          // 2. Load members
          const { data: dbMembers, error: mError } = await supabaseClient
            .from('members')
            .select('*')
            .order('name');
          if (mError) throw mError;
          setMembers(dbMembers || []);

          // 3. Load custom labels
          const { data: dbLabels, error: lError } = await supabaseClient
            .from('labels')
            .select('*')
            .order('name');
          if (lError) throw lError;
          setLabels(dbLabels || []);

          // 4. Load tasks
          const { data: dbTasks, error: tError } = await supabaseClient
            .from('tasks')
            .select('*')
            .order('created_at', { ascending: false });
          if (tError) throw tError;
          setTasks(dbTasks || []);

          // 5. Load comments and activities
          const { data: dbComments, error: cError } = await supabaseClient
            .from('comments')
            .select('*');
          if (cError) throw cError;
          setComments(dbComments || []);

          const { data: dbActivities, error: aError } = await supabaseClient
            .from('activities')
            .select('*');
          if (aError) throw aError;
          setActivities(dbActivities || []);

        } catch (err: any) {
          console.error('Supabase bootstrap failed, falling back to Local Storage Sandbox:', err.message);
          setError(`Supabase connection failed: ${err.message}. Sandbox mode activated.`);
          setIsOfflineSandbox(true);
          setupLocalStorageSandbox();
        } finally {
          setLoading(false);
        }
      } else {
        // No keys provided: load sandbox locally immediately.
        setIsOfflineSandbox(true);
        setupLocalStorageSandbox();
        setLoading(false);
      }
    };

    bootstrapWorkspace();
  }, []);

  const setupLocalStorageSandbox = () => {
    // Sync with browser localStorage
    const savedTasks = localStorage.getItem('np_tasks');
    const savedMembers = localStorage.getItem('np_members');
    const savedLabels = localStorage.getItem('np_labels');
    const savedComments = localStorage.getItem('np_comments');
    const savedActivities = localStorage.getItem('np_activities');

    if (savedTasks && savedMembers && savedLabels) {
      setTasks(JSON.parse(savedTasks));
      setMembers(JSON.parse(savedMembers));
      setLabels(JSON.parse(savedLabels));
      setComments(savedComments ? JSON.parse(savedComments) : []);
      setActivities(savedActivities ? JSON.parse(savedActivities) : []);
    } else {
      // Seed initial beautiful mock data on first load
      setTasks(initialTasks);
      setMembers(initialMembers);
      setLabels(initialLabels);
      setComments([]);
      setActivities([]);
      
      localStorage.setItem('np_tasks', JSON.stringify(initialTasks));
      localStorage.setItem('np_members', JSON.stringify(initialMembers));
      localStorage.setItem('np_labels', JSON.stringify(initialLabels));
      localStorage.setItem('np_comments', JSON.stringify([]));
      localStorage.setItem('np_activities', JSON.stringify([]));
    }
  };

  // Keep local storage up-to-date in sandbox mode
  const syncLocalSandbox = (
    nextTasks: Task[],
    nextMembers: TeamMember[],
    nextLabels: TaskLabel[],
    nextComments: TaskComment[],
    nextActivities: TaskActivity[]
  ) => {
    if (!isOfflineSandbox) return;
    localStorage.setItem('np_tasks', JSON.stringify(nextTasks));
    localStorage.setItem('np_members', JSON.stringify(nextMembers));
    localStorage.setItem('np_labels', JSON.stringify(nextLabels));
    localStorage.setItem('np_comments', JSON.stringify(nextComments));
    localStorage.setItem('np_activities', JSON.stringify(nextActivities));
  };

  // --- Core CRUD Operations ---

  // Create Task
  const addTask = async (
    title: string,
    description = '',
    priority: Task['priority'] = 'normal',
    dueDate = '',
    assigneeId: string | null = null,
    labelIds: string[] = []
  ) => {
    const rawNewTask = {
      title,
      description,
      status: 'todo' as TaskStatus,
      priority,
      due_date: dueDate || null,
      assignee_id: assigneeId || null,
      labels: labelIds,
      user_id: userId
    };

    if (!isOfflineSandbox && supabaseClient) {
      try {
        const { data, error: tError } = await supabaseClient
          .from('tasks')
          .insert([rawNewTask])
          .select()
          .single();

        if (tError) throw tError;
        
        // Map database naming (snake_case) to client UI model (camelCase)
        const mappedTask: Task = {
          id: data.id,
          title: data.title,
          description: data.description,
          status: data.status,
          priority: data.priority,
          dueDate: data.due_date,
          assigneeId: data.assignee_id,
          labels: data.labels || [],
          userId: data.user_id,
          createdAt: data.created_at
        };

        setTasks(prev => [mappedTask, ...prev]);

        // Add "create" activity
        await logActivity(mappedTask.id, 'create', 'Task was created');

      } catch (err: any) {
        console.error('Failed to save task to Supabase:', err);
        setError(err.message);
      }
    } else {
      // Local Sandbox execution
      const mappedTask: Task = {
        id: `t-${Math.random().toString(36).substr(2, 9)}`,
        title,
        description,
        status: 'todo',
        priority,
        dueDate: dueDate || undefined,
        assigneeId: assigneeId || null,
        labels: labelIds,
        userId,
        createdAt: new Date().toISOString()
      };

      const nextTasks = [mappedTask, ...tasks];
      
      // Inline log local activity
      const mockActivity: TaskActivity = {
        id: `act-${Math.random().toString(36).substr(2, 9)}`,
        taskId: mappedTask.id,
        actionType: 'create',
        details: 'Task was created',
        createdAt: new Date().toISOString()
      };
      const nextActivities = [mockActivity, ...activities];

      setTasks(nextTasks);
      setActivities(nextActivities);
      syncLocalSandbox(nextTasks, members, labels, comments, nextActivities);
    }
  };

  // Update Task Properties
  const updateTask = async (taskId: string, updates: Partial<Task>) => {
    // Build human-readable audit text for the activity timeline
    const affectedFields = Object.keys(updates);
    let auditMessage = '';

    if (affectedFields.length === 1) {
      const field = affectedFields[0];
      if (field === 'title') auditMessage = `Renamed task to "${updates.title}"`;
      else if (field === 'description') auditMessage = 'Updated description';
      else if (field === 'priority') auditMessage = `Changed priority to ${updates.priority}`;
      else if (field === 'dueDate') auditMessage = updates.dueDate ? `Set due date to ${updates.dueDate}` : 'Removed due date';
      else if (field === 'assigneeId') {
        const assignedUser = members.find(m => m.id === updates.assigneeId);
        auditMessage = assignedUser ? `Assigned task to ${assignedUser.name}` : 'Unassigned task';
      }
    } else {
      auditMessage = 'Updated task details';
    }

    if (!isOfflineSandbox && supabaseClient) {
      try {
        // Map updates object keys from camelCase back to snake_case for Supabase
        const dbUpdates: any = {};
        if (updates.title !== undefined) dbUpdates.title = updates.title;
        if (updates.description !== undefined) dbUpdates.description = updates.description;
        if (updates.status !== undefined) dbUpdates.status = updates.status;
        if (updates.priority !== undefined) dbUpdates.priority = updates.priority;
        if (updates.dueDate !== undefined) dbUpdates.due_date = updates.dueDate || null;
        if (updates.assigneeId !== undefined) dbUpdates.assignee_id = updates.assigneeId || null;
        if (updates.labels !== undefined) dbUpdates.labels = updates.labels;

        const { error: tError } = await supabaseClient
          .from('tasks')
          .update(dbUpdates)
          .eq('id', taskId);

        if (tError) throw tError;

        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, ...updates } : t));
        if (auditMessage) await logActivity(taskId, 'edit', auditMessage);

      } catch (err: any) {
        console.error('Failed to update Supabase task:', err);
        setError(err.message);
      }
    } else {
      // Local Sandbox execution
      const nextTasks = tasks.map(t => t.id === taskId ? { ...t, ...updates } : t);
      let nextActivities = activities;

      if (auditMessage) {
        const mockActivity: TaskActivity = {
          id: `act-${Math.random().toString(36).substr(2, 9)}`,
          taskId,
          actionType: 'edit',
          details: auditMessage,
          createdAt: new Date().toISOString()
        };
        nextActivities = [mockActivity, ...activities];
      }

      setTasks(nextTasks);
      setActivities(nextActivities);
      syncLocalSandbox(nextTasks, members, labels, comments, nextActivities);
    }
  };

  // Move Task Status (on Drag and Drop)
  const moveTask = async (taskId: string, destinationStatus: TaskStatus) => {
    const targetTask = tasks.find(t => t.id === taskId);
    if (!targetTask) return;
    if (targetTask.status === destinationStatus) return; // Dropped in the same column, ignore

    // Map computer keys to friendly display text
    const formatStatusName = (s: TaskStatus) => {
      if (s === 'todo') return 'To Do';
      if (s === 'in_progress') return 'In Progress';
      if (s === 'in_review') return 'In Review';
      return 'Done';
    };

    const friendlySource = formatStatusName(targetTask.status);
    const friendlyDest = formatStatusName(destinationStatus);
    const movementDetail = `Moved from ${friendlySource} → ${friendlyDest}`;

    if (!isOfflineSandbox && supabaseClient) {
      try {
        const { error: tError } = await supabaseClient
          .from('tasks')
          .update({ status: destinationStatus })
          .eq('id', taskId);

        if (tError) throw tError;

        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: destinationStatus } : t));
        await logActivity(taskId, 'status_change', movementDetail);

      } catch (err: any) {
        console.error('Failed to move Supabase task status:', err);
        setError(err.message);
      }
    } else {
      // Local Sandbox execution
      const nextTasks = tasks.map(t => t.id === taskId ? { ...t, status: destinationStatus } : t);
      
      const mockActivity: TaskActivity = {
        id: `act-${Math.random().toString(36).substr(2, 9)}`,
        taskId,
        actionType: 'status_change',
        details: movementDetail,
        createdAt: new Date().toISOString()
      };
      const nextActivities = [mockActivity, ...activities];

      setTasks(nextTasks);
      setActivities(nextActivities);
      syncLocalSandbox(nextTasks, members, labels, comments, nextActivities);
    }
  };

  // Delete Task
  const deleteTask = async (taskId: string) => {
    if (!isOfflineSandbox && supabaseClient) {
      try {
        const { error: tError } = await supabaseClient
          .from('tasks')
          .delete()
          .eq('id', taskId);

        if (tError) throw tError;

        setTasks(prev => prev.filter(t => t.id !== taskId));
        setComments(prev => prev.filter(c => c.taskId !== taskId));
        setActivities(prev => prev.filter(a => a.taskId !== taskId));

      } catch (err: any) {
        console.error('Failed to delete Supabase task:', err);
        setError(err.message);
      }
    } else {
      // Local Sandbox execution
      const nextTasks = tasks.filter(t => t.id !== taskId);
      const nextComments = comments.filter(c => c.taskId !== taskId);
      const nextActivities = activities.filter(a => a.taskId !== taskId);

      setTasks(nextTasks);
      setComments(nextComments);
      setActivities(nextActivities);
      syncLocalSandbox(nextTasks, members, labels, nextComments, nextActivities);
    }
  };

  // Create Team Member
  const addMember = async (name: string, avatarColor: string) => {
    const rawNewMember = {
      name,
      avatar_color: avatarColor,
      user_id: userId
    };

    if (!isOfflineSandbox && supabaseClient) {
      try {
        const { data, error: mError } = await supabaseClient
          .from('members')
          .insert([rawNewMember])
          .select()
          .single();

        if (mError) throw mError;

        const mappedMember: TeamMember = {
          id: data.id,
          name: data.name,
          avatarColor: data.avatar_color,
          createdAt: data.created_at
        };

        setMembers(prev => [...prev, mappedMember].sort((a, b) => a.name.localeCompare(b.name)));

      } catch (err: any) {
        console.error('Failed to add Supabase team member:', err);
        setError(err.message);
      }
    } else {
      // Local Sandbox execution
      const mappedMember: TeamMember = {
        id: `m-${Math.random().toString(36).substr(2, 9)}`,
        name,
        avatarColor,
        createdAt: new Date().toISOString()
      };

      const nextMembers = [...members, mappedMember].sort((a, b) => a.name.localeCompare(b.name));
      setMembers(nextMembers);
      syncLocalSandbox(tasks, nextMembers, labels, comments, activities);
    }
  };

  // Create Custom Label
  const addLabel = async (name: string, color: string) => {
    const rawNewLabel = {
      name,
      color,
      user_id: userId
    };

    if (!isOfflineSandbox && supabaseClient) {
      try {
        const { data, error: lError } = await supabaseClient
          .from('labels')
          .insert([rawNewLabel])
          .select()
          .single();

        if (lError) throw lError;

        const mappedLabel: TaskLabel = {
          id: data.id,
          name: data.name,
          color: data.color,
          createdAt: data.created_at
        };

        setLabels(prev => [...prev, mappedLabel].sort((a, b) => a.name.localeCompare(b.name)));

      } catch (err: any) {
        console.error('Failed to add Supabase label:', err);
        setError(err.message);
      }
    } else {
      // Local Sandbox execution
      const mappedLabel: TaskLabel = {
        id: `l-${Math.random().toString(36).substr(2, 9)}`,
        name,
        color,
        createdAt: new Date().toISOString()
      };

      const nextLabels = [...labels, mappedLabel].sort((a, b) => a.name.localeCompare(b.name));
      setLabels(nextLabels);
      syncLocalSandbox(tasks, members, nextLabels, comments, activities);
    }
  };

  // Add Card Discussion Comment
  const addComment = async (taskId: string, memberId: string | null, content: string) => {
    const rawNewComment = {
      task_id: taskId,
      member_id: memberId,
      content,
      user_id: userId
    };

    // Construct audit details
    const auditDetail = `Commented: "${content.substring(0, 30)}${content.length > 30 ? '...' : ''}"`;

    if (!isOfflineSandbox && supabaseClient) {
      try {
        const { data, error: cError } = await supabaseClient
          .from('comments')
          .insert([rawNewComment])
          .select()
          .single();

        if (cError) throw cError;

        const mappedComment: TaskComment = {
          id: data.id,
          taskId: data.task_id,
          memberId: data.member_id,
          content: data.content,
          createdAt: data.created_at
        };

        setComments(prev => [...prev, mappedComment]);
        await logActivity(taskId, 'comment', auditDetail);

      } catch (err: any) {
        console.error('Failed to post Supabase comment:', err);
        setError(err.message);
      }
    } else {
      // Local Sandbox execution
      const mappedComment: TaskComment = {
        id: `c-${Math.random().toString(36).substr(2, 9)}`,
        taskId,
        memberId,
        content,
        createdAt: new Date().toISOString()
      };

      const nextComments = [...comments, mappedComment];
      
      const mockActivity: TaskActivity = {
        id: `act-${Math.random().toString(36).substr(2, 9)}`,
        taskId,
        actionType: 'comment',
        details: auditDetail,
        createdAt: new Date().toISOString()
      };
      const nextActivities = [mockActivity, ...activities];

      setComments(nextComments);
      setActivities(nextActivities);
      syncLocalSandbox(tasks, members, labels, nextComments, nextActivities);
    }
  };

  // Append Activity Logs (helper)
  const logActivity = async (taskId: string, actionType: TaskActivity['actionType'], details: string) => {
    if (!supabaseClient || isOfflineSandbox) return;
    try {
      const { data, error: aError } = await supabaseClient
        .from('activities')
        .insert([{ task_id: taskId, action_type: actionType, details, user_id: userId }])
        .select()
        .single();

      if (aError) throw aError;

      const mappedActivity: TaskActivity = {
        id: data.id,
        taskId: data.task_id,
        actionType: data.action_type,
        details: data.details,
        createdAt: data.created_at
      };

      setActivities(prev => [mappedActivity, ...prev]);
    } catch (err) {
      console.warn('Silent activity log insert failure:', err);
    }
  };

  // Filter lists specifically for task detail view
  const getCommentsForTask = (taskId: string) => {
    return comments
      .filter(c => c.taskId === taskId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()); // oldest first for chron thread
  };

  const getActivitiesForTask = (taskId: string) => {
    return activities
      .filter(a => a.taskId === taskId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()); // newest first for timeline
  };

  // Reset sandbox back to default initial values
  const resetSandbox = () => {
    if (!isOfflineSandbox) return;
    localStorage.removeItem('np_tasks');
    localStorage.removeItem('np_members');
    localStorage.removeItem('np_labels');
    localStorage.removeItem('np_comments');
    localStorage.removeItem('np_activities');
    setupLocalStorageSandbox();
  };

  return (
    <StorageContext.Provider value={{
      tasks,
      members,
      labels,
      comments,
      activities,
      isOfflineSandbox,
      loading,
      error,
      addTask,
      updateTask,
      deleteTask,
      moveTask,
      addMember,
      addLabel,
      addComment,
      getCommentsForTask,
      getActivitiesForTask,
      resetSandbox
    }}>
      {children}
    </StorageContext.Provider>
  );
};

export const useWorkspace = () => {
  const context = useContext(StorageContext);
  if (context === undefined) {
    throw new Error('useWorkspace must be used within a StorageProvider');
  }
  return context;
};
