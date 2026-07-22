import React from 'react';
import type { Task, TaskStatus } from '../types';
import { Column } from './Column';

interface BoardProps {
  tasks: Task[];
  onSelectCard: (taskId: string) => void;
}

export const Board: React.FC<BoardProps> = ({ tasks, onSelectCard }) => {
  
  // 1. Define standard, unalterable Kanban stages
  const columnsList: { status: TaskStatus; title: string }[] = [
    { status: 'todo', title: 'To Do' },
    { status: 'in_progress', title: 'In Progress' },
    { status: 'in_review', title: 'In Review' },
    { status: 'done', title: 'Done' }
  ];

  // 2. Map and group tasks by status cleanly
  const tasksByStatus = React.useMemo(() => {
    const groups: Record<TaskStatus, Task[]> = {
      todo: [],
      in_progress: [],
      in_review: [],
      done: []
    };

    tasks.forEach(task => {
      if (groups[task.status]) {
        groups[task.status].push(task);
      } else {
        // Fallback for unexpected states, default to todo
        groups.todo.push(task);
      }
    });

    return groups;
  }, [tasks]);

  return (
    <div className="board-scroll-area">
      <div className="board-columns-grid">
        {columnsList.map(column => (
          <Column
            key={column.status}
            status={column.status}
            title={column.title}
            tasks={tasksByStatus[column.status]}
            onSelectCard={onSelectCard}
          />
        ))}
      </div>
    </div>
  );
};
