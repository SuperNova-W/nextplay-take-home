import React, { useEffect, useMemo, useState } from 'react';
import { LogIn, LogOut, RefreshCw, Tag, Users, X } from 'lucide-react';
import { StorageProvider, useWorkspace } from './store/StorageContext';
import { Board } from './components/Board';
import { Header } from './components/Header';
import { LabelsModal } from './components/LabelsModal';
import { TaskDrawer } from './components/TaskDrawer';
import { TeamModal } from './components/TeamModal';
import type { Task } from './types';
import { toLocalDateKey } from './utils/date';

type TaskWithAssignees = Task & {
  assigneeIds?: string[];
  assigneeId?: string | null;
};

const getAssigneeIds = (task: Task): string[] => {
  const compatibleTask = task as TaskWithAssignees;
  if (Array.isArray(compatibleTask.assigneeIds)) {
    return compatibleTask.assigneeIds;
  }

  return compatibleTask.assigneeId ? [compatibleTask.assigneeId] : [];
};

const WorkspaceUnavailableScreen: React.FC = () => {
  const { error } = useWorkspace();

  return (
    <main className="auth-screen">
      <section className="auth-card" aria-labelledby="workspace-unavailable-title">
        <div className="brand-logo" aria-hidden="true">
          N
        </div>
        <div>
          <p className="eyebrow">Next Play Games</p>
          <h1 id="workspace-unavailable-title">Workspace unavailable</h1>
        </div>
        <div className="inline-error" role="alert">
          {error ?? 'The workspace cannot load until Supabase is configured.'}
        </div>
        <button
          type="button"
          className="btn-primary auth-submit"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </section>
    </main>
  );
};

const OptionalAuthDialog: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const { error, clearError, signIn, signUp } = useWorkspace();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSignup = mode === 'signup';

  if (!isOpen) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setLocalError('');
    clearError();

    try {
      if (isSignup) {
        await signUp(email, password);
      } else {
        await signIn(email, password);
      }
      onClose();
    } catch (cause) {
      setLocalError(
        cause instanceof Error
          ? cause.message
          : isSignup
            ? 'Could not create that account.'
            : 'Could not sign in.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="auth-card optional-auth-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="optional-auth-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="modal-close-btn auth-close-button"
          aria-label="Close account dialog"
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>

        <div>
          <p className="eyebrow">Optional account</p>
          <h1 id="optional-auth-title">{isSignup ? 'Create an account' : 'Sign in'}</h1>
          <p className="auth-helper">
            Guest mode works without this. Signing in switches to your account workspace.
          </p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="auth-email">
              Email
            </label>
            <input
              id="auth-email"
              className="form-input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="auth-password">
              Password
            </label>
            <input
              id="auth-password"
              className="form-input"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              minLength={6}
              required
            />
          </div>

          {(localError || error) && (
            <div className="inline-error" role="alert">
              {localError || error}
            </div>
          )}

          <button
            type="submit"
            className="btn-primary auth-submit"
            disabled={isSubmitting || !email.trim() || password.length < 6}
          >
            {isSubmitting
              ? isSignup
                ? 'Creating...'
                : 'Signing in...'
              : isSignup
                ? 'Create account'
                : 'Sign in'}
          </button>
        </form>

        <button
          type="button"
          className="auth-mode-button"
          onClick={() => {
            clearError();
            setLocalError('');
            setMode(isSignup ? 'signin' : 'signup');
          }}
        >
          {isSignup ? 'Already have an account? Sign in' : 'Need an account? Create one'}
        </button>
      </section>
    </div>
  );
};

const MainAppContent: React.FC = () => {
  const workspace = useWorkspace();
  const {
    tasks,
    members,
    labels,
    isOfflineSandbox,
    availability,
    userEmail,
    isAnonymousUser,
    loading,
    error,
    addTask,
    clearError,
    resetSandbox,
    signOut,
  } = workspace;

  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [labelFilter, setLabelFilter] = useState('all');
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isLabelsModalOpen, setIsLabelsModalOpen] = useState(false);
  const [isAuthDialogOpen, setIsAuthDialogOpen] = useState(false);
  const [isCreatingTask, setIsCreatingTask] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const hasCloudLoadError =
    availability === 'cloud-unavailable' ||
    (!isOfflineSandbox &&
      Boolean(error?.startsWith('Supabase workspace failed to load')));
  const canCreateTask = availability === 'cloud-ready';

  const hasActiveFilters =
    search.trim().length > 0 ||
    priorityFilter !== 'all' ||
    assigneeFilter !== 'all' ||
    labelFilter !== 'all';

  useEffect(() => {
    if (
      assigneeFilter !== 'all' &&
      assigneeFilter !== 'unassigned' &&
      !members.some((member) => member.id === assigneeFilter)
    ) {
      setAssigneeFilter('all');
    }
  }, [assigneeFilter, members]);

  useEffect(() => {
    if (
      labelFilter !== 'all' &&
      !labels.some((label) => label.id === labelFilter)
    ) {
      setLabelFilter('all');
    }
  }, [labelFilter, labels]);

  const filteredTasks = useMemo(() => {
    const query = search.toLocaleLowerCase().trim();

    return tasks.filter((task) => {
      const matchesSearch =
        !query ||
        task.title.toLocaleLowerCase().includes(query) ||
        task.description?.toLocaleLowerCase().includes(query);
      const matchesPriority =
        priorityFilter === 'all' || task.priority === priorityFilter;
      const assigneeIds = getAssigneeIds(task);
      const matchesAssignee =
        assigneeFilter === 'all' ||
        (assigneeFilter === 'unassigned' && assigneeIds.length === 0) ||
        assigneeIds.includes(assigneeFilter);
      const matchesLabel =
        labelFilter === 'all' || (task.labels ?? []).includes(labelFilter);

      return Boolean(
        matchesSearch &&
          matchesPriority &&
          matchesAssignee &&
          matchesLabel,
      );
    });
  }, [assigneeFilter, labelFilter, priorityFilter, search, tasks]);

  const sidebarMetrics = useMemo(() => {
    const completed = tasks.filter((task) => task.status === 'done').length;
    const today = toLocalDateKey();
    const overdue = tasks.filter(
      (task) =>
        task.status !== 'done' && Boolean(task.dueDate && task.dueDate < today),
    ).length;

    return {
      total: tasks.length,
      completed,
      active: tasks.length - completed,
      overdue,
    };
  }, [tasks]);

  const clearFilters = () => {
    setSearch('');
    setPriorityFilter('all');
    setAssigneeFilter('all');
    setLabelFilter('all');
  };

  const handleCreateTask = async () => {
    if (isCreatingTask || !canCreateTask) return;

    setIsCreatingTask(true);
    setActionMessage('');

    try {
      const createdTask = await addTask(
        'Untitled task',
        '',
        'normal',
        '',
        null,
        [],
      );

      setActiveTaskId(createdTask.id);
      setActionMessage('Task created. Add the details in the open panel.');
    } catch {
      setActionMessage('The task could not be created. Please try again.');
    } finally {
      setIsCreatingTask(false);
    }
  };

  if (loading) {
    return (
      <main className="loading-screen" aria-busy="true">
        <span className="loading-spinner" aria-hidden="true" />
        <div>
          <h1>Opening your guest workspace</h1>
          <p role="status">Creating or restoring your anonymous Supabase session…</p>
        </div>
      </main>
    );
  }

  if (availability === 'cloud-unavailable') {
    return <WorkspaceUnavailableScreen />;
  }

  return (
    <>
      <a className="skip-link" href="#board">
        Skip to task board
      </a>

      <div className="app-container">
        <aside className="app-sidebar" aria-label="Workspace navigation">
          <div className="brand-section">
            <div className="brand-logo" aria-hidden="true">
              N
            </div>
            <div>
              <h1>Playboard</h1>
              <p className="brand-subtitle">Next Play Games</p>
            </div>
          </div>

          <section className="sidebar-stats" aria-labelledby="workspace-stats">
            <h2 id="workspace-stats">Workspace pulse</h2>
            <dl>
              <div className="stat-row">
                <dt>All tasks</dt>
                <dd>{sidebarMetrics.total}</dd>
              </div>
              <div className="stat-row">
                <dt>Active</dt>
                <dd>{sidebarMetrics.active}</dd>
              </div>
              <div className="stat-row">
                <dt>Completed</dt>
                <dd>{sidebarMetrics.completed}</dd>
              </div>
              <div className="stat-row">
                <dt>Overdue</dt>
                <dd className={sidebarMetrics.overdue > 0 ? 'is-overdue' : ''}>
                  {sidebarMetrics.overdue}
                </dd>
              </div>
            </dl>
          </section>

          <nav className="sidebar-actions" aria-label="Workspace settings">
            <button type="button" onClick={() => setIsTeamModalOpen(true)}>
              <Users size={18} aria-hidden="true" />
              Manage team
            </button>
            <button type="button" onClick={() => setIsLabelsModalOpen(true)}>
              <Tag size={18} aria-hidden="true" />
              Manage labels
            </button>
          </nav>

          <section className="sync-panel" aria-label="Workspace sync status">
            <div className="sync-status">
              <span
                className={`sync-dot ${
                  hasCloudLoadError
                    ? 'is-error'
                    : isOfflineSandbox
                      ? 'is-sandbox'
                      : ''
                }`}
                aria-hidden="true"
              />
              <strong>
                {hasCloudLoadError
                  ? 'Cloud sync unavailable'
                  : isOfflineSandbox
                    ? 'Local sandbox'
                    : isAnonymousUser
                      ? 'Guest workspace'
                      : 'Signed in'}
              </strong>
            </div>
            <p>
              {hasCloudLoadError
                ? 'Retry after checking the Supabase project settings.'
                : isOfflineSandbox
                  ? 'Changes stay in this browser so you can explore safely.'
                  : isAnonymousUser
                    ? 'You are using an anonymous Supabase session. Sign in only if you want an account workspace.'
                    : `Signed in as ${userEmail ?? 'your account'}.`}
            </p>
            {isOfflineSandbox && (
              <button
                type="button"
                className="reset-sandbox-button"
                onClick={() => {
                  if (
                    window.confirm(
                      'Reset the local sandbox to the original demo tasks? Your local changes will be removed.',
                    )
                  ) {
                    try {
                      resetSandbox();
                    } catch {
                      // StorageContext exposes the actionable storage error in the banner.
                    }
                  }
                }}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Reset demo
              </button>
            )}
            {!isOfflineSandbox && isAnonymousUser && (
              <button
                type="button"
                className="reset-sandbox-button"
                onClick={() => setIsAuthDialogOpen(true)}
              >
                <LogIn size={16} aria-hidden="true" />
                Sign in
              </button>
            )}
            {!isOfflineSandbox && !isAnonymousUser && (
              <button
                type="button"
                className="reset-sandbox-button"
                onClick={() => {
                  void signOut();
                }}
              >
                <LogOut size={16} aria-hidden="true" />
                Sign out
              </button>
            )}
          </section>
        </aside>

        <main className="workspace-container">
          {isOfflineSandbox && (
            <div className="sandbox-banner" role="status">
              <span className="glowing-dot" aria-hidden="true" />
              <span>
                <strong>Demo mode:</strong> changes are saved in this browser.
              </span>
            </div>
          )}

          <Header
            search={search}
            setSearch={setSearch}
            priorityFilter={priorityFilter}
            setPriorityFilter={setPriorityFilter}
            assigneeFilter={assigneeFilter}
            setAssigneeFilter={setAssigneeFilter}
            labelFilter={labelFilter}
            setLabelFilter={setLabelFilter}
            onCreateTask={handleCreateTask}
            isCreatingTask={isCreatingTask}
            canCreateTask={canCreateTask}
            hasActiveFilters={hasActiveFilters}
            onClearFilters={clearFilters}
            onOpenTeam={() => setIsTeamModalOpen(true)}
            onOpenLabels={() => setIsLabelsModalOpen(true)}
          />

          <div className="app-announcements" aria-live="polite" aria-atomic="true">
            {actionMessage}
          </div>

          {error && (
            <div className="error-banner" role="alert">
              <div>
                <strong>We hit a sync issue.</strong>
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={
                  hasCloudLoadError
                    ? () => window.location.reload()
                    : clearError
                }
                aria-label={
                  hasCloudLoadError ? 'Retry cloud sync' : 'Dismiss sync error'
                }
              >
                {hasCloudLoadError ? (
                  <RefreshCw size={18} aria-hidden="true" />
                ) : (
                  <X size={18} aria-hidden="true" />
                )}
              </button>
            </div>
          )}

          <Board
            tasks={filteredTasks}
            onSelectCard={setActiveTaskId}
            isFiltered={hasActiveFilters}
            onClearFilters={clearFilters}
            onCreateTask={handleCreateTask}
            canCreateTask={canCreateTask}
          />

          <TaskDrawer
            taskId={activeTaskId}
            onClose={() => setActiveTaskId(null)}
          />
          <TeamModal
            isOpen={isTeamModalOpen}
            onClose={() => setIsTeamModalOpen(false)}
          />
          <LabelsModal
            isOpen={isLabelsModalOpen}
            onClose={() => setIsLabelsModalOpen(false)}
          />
          <OptionalAuthDialog
            isOpen={isAuthDialogOpen}
            onClose={() => setIsAuthDialogOpen(false)}
          />
        </main>
      </div>
    </>
  );
};

export default function App() {
  return (
    <StorageProvider>
      <MainAppContent />
    </StorageProvider>
  );
}
