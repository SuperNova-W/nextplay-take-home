import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useWorkspace } from '../store/StorageContext';
import { toLocalDateKey } from '../utils/date';

interface HeaderProps {
  search: string;
  setSearch: (value: string) => void;
  priorityFilter: string;
  setPriorityFilter: (value: string) => void;
  assigneeFilter: string;
  setAssigneeFilter: (value: string) => void;
  labelFilter: string;
  setLabelFilter: (value: string) => void;
  onCreateTask: () => void | Promise<void>;
  isCreatingTask: boolean;
  canCreateTask: boolean;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onOpenTeam: () => void;
  onOpenLabels: () => void;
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
  isCreatingTask,
  canCreateTask,
  hasActiveFilters,
  onClearFilters,
  onOpenTeam,
  onOpenLabels,
}) => {
  const { tasks, members, labels } = useWorkspace();

  const stats = React.useMemo(() => {
    const inProgress = tasks.filter(
      (task) => task.status === 'in_progress',
    ).length;
    const completed = tasks.filter((task) => task.status === 'done').length;
    const today = toLocalDateKey();
    const overdue = tasks.filter(
      (task) =>
        task.status !== 'done' && Boolean(task.dueDate && task.dueDate < today),
    ).length;

    return { total: tasks.length, inProgress, completed, overdue };
  }, [tasks]);

  return (
    <header className="workspace-header">
      <div className="workspace-heading-row">
        <div>
          <p className="eyebrow">Production workspace</p>
          <h2>Game development board</h2>
        </div>

        <div className="mobile-management-actions">
          <button type="button" onClick={onOpenTeam} aria-label="Manage team">
            <Users size={19} aria-hidden="true" />
          </button>
          <button type="button" onClick={onOpenLabels} aria-label="Manage labels">
            <Tag size={19} aria-hidden="true" />
          </button>
        </div>

        <dl className="header-metrics" aria-label="Board metrics">
          <div>
            <dt>Total</dt>
            <dd>{stats.total}</dd>
          </div>
          <div>
            <dt>In progress</dt>
            <dd>{stats.inProgress}</dd>
          </div>
          <div>
            <dt>
              <CheckCircle2 size={15} aria-hidden="true" />
              Done
            </dt>
            <dd>{stats.completed}</dd>
          </div>
          {stats.overdue > 0 && (
            <div className="metric-overdue">
              <dt>
                <AlertCircle size={15} aria-hidden="true" />
                Overdue
              </dt>
              <dd>{stats.overdue}</dd>
            </div>
          )}
        </dl>
      </div>

      <div className="search-filter-controls" aria-label="Search and filters">
        <div className="search-box">
          <Search size={18} className="search-icon" aria-hidden="true" />
          <label className="sr-only" htmlFor="task-search">
            Search tasks
          </label>
          <input
            id="task-search"
            type="search"
            placeholder="Search tasks"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              className="clear-search-button"
              onClick={() => setSearch('')}
              aria-label="Clear task search"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="filter-selects">
          <SlidersHorizontal
            className="filter-icon"
            size={17}
            aria-hidden="true"
          />

          <label className="sr-only" htmlFor="priority-filter">
            Filter by priority
          </label>
          <select
            id="priority-filter"
            className="filter-dropdown"
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value)}
          >
            <option value="all">All priorities</option>
            <option value="low">Low priority</option>
            <option value="normal">Normal priority</option>
            <option value="high">High priority</option>
          </select>

          <label className="sr-only" htmlFor="assignee-filter">
            Filter by assignee
          </label>
          <select
            id="assignee-filter"
            className="filter-dropdown"
            value={assigneeFilter}
            onChange={(event) => setAssigneeFilter(event.target.value)}
          >
            <option value="all">All assignees</option>
            <option value="unassigned">Unassigned</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="label-filter">
            Filter by label
          </label>
          <select
            id="label-filter"
            className="filter-dropdown"
            value={labelFilter}
            onChange={(event) => setLabelFilter(event.target.value)}
          >
            <option value="all">All labels</option>
            {labels.map((label) => (
              <option key={label.id} value={label.id}>
                {label.name}
              </option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            className="clear-filters-button"
            onClick={onClearFilters}
          >
            Clear filters
          </button>
        )}

        <button
          type="button"
          className="create-task-btn"
          onClick={onCreateTask}
          disabled={isCreatingTask || !canCreateTask}
        >
          <Plus size={18} strokeWidth={2.5} aria-hidden="true" />
          {isCreatingTask ? 'Creating…' : 'Create task'}
        </button>
      </div>
    </header>
  );
};
