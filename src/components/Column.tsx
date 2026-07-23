import React, { useState } from 'react';
import { Layers } from 'lucide-react';
import type { Task, TaskStatus } from '../types';
import { useWorkspace } from '../store/StorageContext';
import { Card } from './Card';

interface ColumnProps {
  status: TaskStatus;
  title: string;
  tasks: Task[];
  onSelectCard: (taskId: string) => void;
}

export const Column: React.FC<ColumnProps> = ({
  status,
  title,
  tasks,
  onSelectCard,
}) => {
  const { moveTask } = useWorkspace();
  const [isDragOver, setIsDragOver] = useState(false);
  const headingId = `column-${status}`;

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };

  const handleDragEnter = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (event: React.DragEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragOver(false);
    const taskId = event.dataTransfer.getData('text/plain');
    if (!taskId) return;

    try {
      await moveTask(taskId, status);
    } catch {
      // StorageContext exposes the actionable sync error in the global banner.
    }
  };

  return (
    <section
      className={`board-column ${isDragOver ? 'drag-over' : ''}`}
      aria-labelledby={headingId}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <header className="column-header">
        <div className="column-header-left">
          <span className={`column-dot ${status}`} aria-hidden="true" />
          <h2 id={headingId}>{title}</h2>
          <span className="column-count" aria-label={`${tasks.length} tasks`}>
            {tasks.length}
          </span>
        </div>
      </header>

      <div className="column-scroll-container">
        {tasks.length > 0 ? (
          tasks.map((task) => (
            <Card
              key={task.id}
              task={task}
              onSelect={() => onSelectCard(task.id)}
            />
          ))
        ) : (
          <div className="column-empty-placeholder">
            <Layers size={20} strokeWidth={1.6} aria-hidden="true" />
            <strong>No tasks here</strong>
            <span>Drag one in or use a card’s stage menu.</span>
          </div>
        )}
      </div>
    </section>
  );
};
