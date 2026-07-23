import React from 'react';
import { ListFilter, Plus } from 'lucide-react';
import type { Task, TaskStatus } from '../types';
import { Column } from './Column';

interface BoardProps {
  tasks: Task[];
  onSelectCard: (taskId: string) => void;
  isFiltered: boolean;
  onClearFilters: () => void;
  onCreateTask: () => void | Promise<void>;
  canCreateTask: boolean;
}

const COLUMNS: { status: TaskStatus; title: string }[] = [
  { status: 'todo', title: 'To do' },
  { status: 'in_progress', title: 'In progress' },
  { status: 'in_review', title: 'In review' },
  { status: 'done', title: 'Done' },
];

export const Board: React.FC<BoardProps> = ({
  tasks,
  onSelectCard,
  isFiltered,
  onClearFilters,
  onCreateTask,
  canCreateTask,
}) => {
  const tasksByStatus = React.useMemo(() => {
    const groups: Record<TaskStatus, Task[]> = {
      todo: [],
      in_progress: [],
      in_review: [],
      done: [],
    };

    tasks.forEach((task) => {
      (groups[task.status] ?? groups.todo).push(task);
    });

    return groups;
  }, [tasks]);

  if (tasks.length === 0) {
    return (
      <section id="board" className="board-empty-state" aria-labelledby="empty-title">
        <div className="empty-state-icon" aria-hidden="true">
          {isFiltered ? <ListFilter size={26} /> : <Plus size={26} />}
        </div>
        <h2 id="empty-title">
          {isFiltered ? 'No tasks match these filters' : 'Ready for the next play?'}
        </h2>
        <p>
          {isFiltered
            ? 'Try a broader search or clear the filters to see the full board.'
            : canCreateTask
              ? 'Create the first task and turn the idea into an actionable next step.'
              : 'Cloud sync needs to reconnect before this workspace can accept changes.'}
        </p>
        <button
          type="button"
          className={isFiltered ? 'btn-secondary' : 'btn-primary'}
          onClick={isFiltered ? onClearFilters : onCreateTask}
          disabled={!isFiltered && !canCreateTask}
        >
          {isFiltered ? 'Clear all filters' : canCreateTask ? 'Create your first task' : 'Cloud sync unavailable'}
        </button>
      </section>
    );
  }

  return (
    <section
      id="board"
      className="board-scroll-area"
      aria-label="Kanban task board"
    >
      <div className="board-columns-grid">
        {COLUMNS.map((column) => (
          <Column
            key={column.status}
            status={column.status}
            title={column.title}
            tasks={tasksByStatus[column.status]}
            onSelectCard={onSelectCard}
          />
        ))}
      </div>
    </section>
  );
};
