import React, { useState } from 'react';
import { Layers } from 'lucide-react';
import type { Task, TaskStatus } from '../types';
import { Card } from './Card';
import { useWorkspace } from '../store/StorageContext';

interface ColumnProps {
  status: TaskStatus;
  title: string;
  tasks: Task[];
  onSelectCard: (taskId: string) => void;
}

export const Column: React.FC<ColumnProps> = ({ status, title, tasks, onSelectCard }) => {
  const { moveTask } = useWorkspace();
  const [isDragOver, setIsDragOver] = useState(false);

  // 1. Drag Target Overlays
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault(); // Required for onDrop to trigger
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    
    const taskId = e.dataTransfer.getData('text/plain');
    if (taskId) {
      await moveTask(taskId, status);
    }
  };

  return (
    <div
      className={`board-column ${isDragOver ? 'drag-over' : ''}`}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Column Header */}
      <div className="column-header">
        <div className="column-header-left">
          <span className={`column-dot ${status}`} />
          <h2>{title}</h2>
          <span className="column-count">{tasks.length}</span>
        </div>
      </div>

      {/* Cards List container */}
      <div className="column-scroll-container">
        {tasks.length > 0 ? (
          tasks.map(task => (
            <Card
              key={task.id}
              task={task}
              onSelect={() => onSelectCard(task.id)}
            />
          ))
        ) : (
          <div className="column-empty-placeholder">
            <Layers size={18} strokeWidth={1.5} />
            <span>Drop tasks here</span>
          </div>
        )}
      </div>
    </div>
  );
};
