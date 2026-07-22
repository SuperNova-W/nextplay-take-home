import React, { useState } from 'react';
import { StorageProvider, useWorkspace } from './store/StorageContext';
import { Header } from './components/Header';
import { Board } from './components/Board';
import { TaskDrawer } from './components/TaskDrawer';
import { TeamModal } from './components/TeamModal';
import { LabelsModal } from './components/LabelsModal';
import { Users, Tag, RefreshCw } from 'lucide-react';

const MainAppContent: React.FC = () => {
  const {
    tasks,
    isOfflineSandbox,
    loading,
    error,
    addTask,
    resetSandbox
  } = useWorkspace();

  // Selected task in detail drawer
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  // Search & Filtering States
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [labelFilter, setLabelFilter] = useState('all');

  // Modals Visibility
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isLabelsModalOpen, setIsLabelsModalOpen] = useState(false);

  // Auto-filtering engine (fuzzy matching)
  const filteredTasks = React.useMemo(() => {
    return tasks.filter(task => {
      // 1. Title/Description search
      const query = search.toLowerCase().trim();
      const matchesSearch = !query || 
        task.title.toLowerCase().includes(query) || 
        (task.description && task.description.toLowerCase().includes(query));

      // 2. Priority Filter
      const matchesPriority = priorityFilter === 'all' || task.priority === priorityFilter;

      // 3. Assignee Filter
      const matchesAssignee = assigneeFilter === 'all' || 
        (assigneeFilter === 'unassigned' && !task.assigneeId) || 
        task.assigneeId === assigneeFilter;

      // 4. Label Filter
      const matchesLabel = labelFilter === 'all' || 
        (task.labels && task.labels.includes(labelFilter));

      return matchesSearch && matchesPriority && matchesAssignee && matchesLabel;
    });
  }, [tasks, search, priorityFilter, assigneeFilter, labelFilter]);

  // Premium workflow: "+ Create Task" makes a draft and opens it instantly in drawer
  const handleCreateTask = async () => {
    const draftTitle = 'New Task Draft';
    const draftDesc = 'Details...';
    
    // We search the existing task list to see if we can find the new task ID
    // Since we want to open it, let's capture the state pre-addition or add it
    // Wait, let's create a temporary unique identifier or let addTask return it or let us select the first task in list!
    // Since our provider adds to the front of the list, we can just grab the top task after addition!
    await addTask(draftTitle, draftDesc, 'normal', '', null, []);
  };

  // Safe fetch for newly prepended draft task
  React.useEffect(() => {
    // If a new draft task was prepended, select it
    const latestTask = tasks[0];
    if (latestTask && latestTask.title === 'New Task Draft' && latestTask.description === 'Details...') {
      setActiveTaskId(latestTask.id);
      // Clean up draft content slightly on select
      updateTaskDraftSilently(latestTask.id);
    }
  }, [tasks.length]);

  const { updateTask } = useWorkspace();
  const updateTaskDraftSilently = async (id: string) => {
    await updateTask(id, { title: 'Untitled Task', description: '' });
  };

  // Sidebar stats computing
  const sidebarMetrics = React.useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter(t => t.status === 'done').length;
    const active = total - completed;
    
    const todayStr = new Date().toISOString().split('T')[0];
    const overdue = tasks.filter(t => 
      t.status !== 'done' && 
      t.dueDate && 
      t.dueDate < todayStr
    ).length;

    return { total, completed, active, overdue };
  }, [tasks]);

  if (loading) {
    return (
      <div style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#090a0c',
        color: '#f3f4f6',
        gap: '16px'
      }}>
        <div style={{
          width: '32px',
          height: '32px',
          border: '3px solid var(--brand-primary-hover)',
          borderTopColor: 'transparent',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }} />
        <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          Syncing workspace tables...
        </span>
        <style>{`
          @keyframes spin { to { transform: rotate(360deg); } }
        `}</style>
      </div>
    );
  }

  return (
    <div className="app-container">
      
      {/* 1. Global Navigation Sidebar */}
      <aside className="app-sidebar">
        
        {/* Brand Banner */}
        <div className="brand-section">
          <div className="brand-logo">N</div>
          <div>
            <h1>Playboard</h1>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              Next Play Games
            </span>
          </div>
        </div>

        {/* Workspace Summary Stats card */}
        <div className="sidebar-stats">
          <h3>Workspace Stats</h3>
          <div className="stat-row">
            <span style={{ color: 'var(--text-secondary)' }}>All tasks</span>
            <span className="val">{sidebarMetrics.total}</span>
          </div>
          <div className="stat-row">
            <span style={{ color: 'var(--text-secondary)' }}>In progress</span>
            <span className="val">{sidebarMetrics.active}</span>
          </div>
          <div className="stat-row">
            <span style={{ color: 'var(--text-secondary)' }}>Completed</span>
            <span className="val">{sidebarMetrics.completed}</span>
          </div>
          <div className="stat-row">
            <span style={{ color: 'var(--text-secondary)' }}>Overdue</span>
            <span className="val" style={{ color: sidebarMetrics.overdue > 0 ? 'var(--priority-high)' : 'inherit' }}>
              {sidebarMetrics.overdue}
            </span>
          </div>
        </div>

        {/* Global Action Modals selectors */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '24px' }}>
          <button
            onClick={() => setIsTeamModalOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 12px',
              background: 'var(--bg-deep)',
              border: '1px solid var(--border-dim)',
              borderRadius: 'var(--border-radius-md)',
              fontSize: '0.85rem',
              fontWeight: 500,
              color: 'var(--text-secondary)',
              textAlign: 'left'
            }}
          >
            <Users size={14} />
            <span>Manage Team...</span>
          </button>

          <button
            onClick={() => setIsLabelsModalOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 12px',
              background: 'var(--bg-deep)',
              border: '1px solid var(--border-dim)',
              borderRadius: 'var(--border-radius-md)',
              fontSize: '0.85rem',
              fontWeight: 500,
              color: 'var(--text-secondary)',
              textAlign: 'left'
            }}
          >
            <Tag size={14} />
            <span>Custom Labels...</span>
          </button>
        </div>

        {/* Real-time sync status section */}
        <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border-dim)', paddingTop: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: isOfflineSandbox ? '#f59e0b' : '#10b981',
                boxShadow: `0 0 8px ${isOfflineSandbox ? '#f59e0b' : '#10b981'}`
              }}
            />
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {isOfflineSandbox ? 'Sandbox Mode' : 'Cloud Sync Active'}
            </span>
          </div>
          
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: '1.4', marginBottom: '12px' }}>
            {isOfflineSandbox 
              ? 'Running locally in localStorage sandbox. Create tasks and move them immediately.'
              : 'Synced with Supabase database. Guest RLS policies enabled.'}
          </p>

          {isOfflineSandbox && (
            <button
              onClick={() => {
                if (window.confirm('Reset local sandbox back to original demo tasks? This deletes all your local modifications.')) {
                  resetSandbox();
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.75rem',
                color: 'var(--brand-primary)',
                fontWeight: 600,
                background: 'none'
              }}
            >
              <RefreshCw size={12} />
              Reset Local Sandbox
            </button>
          )}
        </div>

      </aside>

      {/* 2. Main Workspace Board Area */}
      <main className="workspace-container">
        
        {/* Banner highlighting Offline sandbox mode if active */}
        {isOfflineSandbox && (
          <div className="sandbox-banner">
            <div>
              <span className="glowing-dot" />
              <span>
                <strong>Demo Sandbox Active:</strong> Tasks are saved locally. Connect your Supabase instance by setting credentials in <code>.env</code>.
              </span>
            </div>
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
        />

        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            borderBottom: '1px solid rgba(239, 68, 68, 0.2)',
            padding: '8px 32px',
            color: 'var(--priority-high)',
            fontSize: '0.8rem',
            fontWeight: 500
          }}>
            {error}
          </div>
        )}

        <Board
          tasks={filteredTasks}
          onSelectCard={setActiveTaskId}
        />

        {/* Drawer detail panel slides open if card selected */}
        <TaskDrawer
          taskId={activeTaskId}
          onClose={() => setActiveTaskId(null)}
        />

        {/* Sidebar trigger modals */}
        <TeamModal
          isOpen={isTeamModalOpen}
          onClose={() => setIsTeamModalOpen(false)}
        />

        <LabelsModal
          isOpen={isLabelsModalOpen}
          onClose={() => setIsLabelsModalOpen(false)}
        />

      </main>

    </div>
  );
};

export default function App() {
  return (
    <StorageProvider>
      <MainAppContent />
    </StorageProvider>
  );
}
