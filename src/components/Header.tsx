import React from 'react';
import { Search, Plus, CheckCircle2, AlertCircle, PlayCircle, BarChart2 } from 'lucide-react';
import { useWorkspace } from '../store/StorageContext';

interface HeaderProps {
  search: string;
  setSearch: (s: string) => void;
  priorityFilter: string;
  setPriorityFilter: (p: string) => void;
  assigneeFilter: string;
  setAssigneeFilter: (a: string) => void;
  labelFilter: string;
  setLabelFilter: (l: string) => void;
  onCreateTask: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  search,
  setSearch,
  priorityFilter,
  setPriorityFilter,
  assigneeFilter,
  setAssigneeFilter,
  labelFilter,
  setLabelFilter,
  onCreateTask,
}) => {
  const { tasks, members, labels } = useWorkspace();

  // Compute live board stats for display
  const stats = React.useMemo(() => {
    const total = tasks.length;
    const inProgress = tasks.filter(t => t.status === 'in_progress').length;
    const completed = tasks.filter(t => t.status === 'done').length;
    
    const todayStr = new Date().toISOString().split('T')[0];
    const overdue = tasks.filter(t => 
      t.status !== 'done' && 
      t.dueDate && 
      t.dueDate < todayStr
    ).length;

    return { total, inProgress, completed, overdue };
  }, [tasks]);

  return (
    <header className="workspace-header">
      {/* 1. Live Stats Display on the Left */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)' }}>
          <BarChart2 size={16} />
          <span style={{ fontSize: '0.85rem', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            Metrics
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ color: 'var(--text-muted)' }}>Total:</span>
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{stats.total}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <PlayCircle size={14} style={{ color: 'var(--status-progress)' }} />
            <span style={{ color: 'var(--text-muted)' }}>Active:</span>
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{stats.inProgress}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle2 size={14} style={{ color: 'var(--status-done)' }} />
            <span style={{ color: 'var(--text-muted)' }}>Done:</span>
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{stats.completed}</span>
          </div>
          {stats.overdue > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '2px 8px', borderRadius: '4px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.15)' }}>
              <AlertCircle size={12} style={{ color: 'var(--priority-high)' }} />
              <span style={{ color: 'var(--priority-high)', fontWeight: 600, fontSize: '0.75rem' }}>{stats.overdue} Overdue</span>
            </div>
          )}
        </div>
      </div>

      {/* 2. Custom Filters & Action Center on the Right */}
      <div className="search-filter-controls">
        <div className="search-box">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search tasks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="filter-selects">
          {/* Priority Filter */}
          <select
            className="filter-dropdown"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="all">Any Priority</option>
            <option value="low">Low Priority</option>
            <option value="normal">Normal Priority</option>
            <option value="high">High Priority</option>
          </select>

          {/* Assignee Filter */}
          <select
            className="filter-dropdown"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
          >
            <option value="all">Any Assignee</option>
            <option value="unassigned">Unassigned</option>
            {members.map(member => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>

          {/* Label Filter */}
          <select
            className="filter-dropdown"
            value={labelFilter}
            onChange={(e) => setLabelFilter(e.target.value)}
          >
            <option value="all">Any Tag</option>
            {labels.map(label => (
              <option key={label.id} value={label.id}>
                {label.name}
              </option>
            ))}
          </select>
        </div>

        <button className="create-task-btn" onClick={onCreateTask}>
          <Plus size={16} strokeWidth={2.5} />
          Create Task
        </button>
      </div>
    </header>
  );
};
