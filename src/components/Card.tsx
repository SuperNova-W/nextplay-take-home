import React, { useState } from 'react';
import { Calendar, AlertTriangle, Clock, MessageSquare } from 'lucide-react';
import type { Task, TaskLabel } from '../types';
import { useWorkspace } from '../store/StorageContext';

interface CardProps {
  task: Task;
  onSelect: () => void;
}

export const Card: React.FC<CardProps> = ({ task, onSelect }) => {
  const { members, labels, comments } = useWorkspace();
  const [isLocalDragging, setIsLocalDragging] = useState(false);

  // 1. Resolve team member and label models
  const assignee = task.assigneeId ? members.find(m => m.id === task.assigneeId) : null;
  const cardLabels = (task.labels || [])
    .map(labelId => labels.find(l => l.id === labelId))
    .filter((l): l is TaskLabel => !!l);

  // Get active comment count for this task
  const taskCommentsCount = comments.filter(c => c.taskId === task.id).length;

  // 2. Format custom initials for avatars (e.g., "Alex Rivera" -> "AR")
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(part => part[0])
      .slice(0, 2)
      .join('');
  };

  // 3. Compute detailed due date visual feedback
  const getDueDateFeedback = () => {
    if (!task.dueDate) return null;
    if (task.status === 'done') {
      return { text: task.dueDate, urgency: 'done' as const };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const due = new Date(task.dueDate + 'T00:00:00'); // enforce local timezone parsing
    due.setHours(0, 0, 0, 0);

    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { text: `Overdue by ${Math.abs(diffDays)}d`, urgency: 'overdue' as const };
    } else if (diffDays === 0) {
      return { text: 'Due Today', urgency: 'due-soon' as const };
    } else if (diffDays === 1) {
      return { text: 'Due Tomorrow', urgency: 'due-soon' as const };
    } else if (diffDays <= 3) {
      return { text: `Due in ${diffDays}d`, urgency: 'due-soon' as const };
    } else {
      // standard normal due date format
      const formattedDate = due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return { text: formattedDate, urgency: 'normal' as const };
    }
  };

  const dueFeedback = getDueDateFeedback();

  // 4. Drag & Drop Event Hooks
  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', task.id);
    
    // Add visual delay so original element looks half-hidden while dragging
    setTimeout(() => {
      setIsLocalDragging(true);
    }, 0);
  };

  const handleDragEnd = () => {
    setIsLocalDragging(false);
  };

  return (
    <div
      className={`task-card ${isLocalDragging ? 'is-dragging' : ''}`}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onClick={onSelect}
    >
      {/* Labels Header */}
      {cardLabels.length > 0 && (
        <div className="task-card-header">
          <div className="task-card-labels">
            {cardLabels.map(label => (
              <span
                key={label.id}
                className="label-pill"
                style={{
                  backgroundColor: `${label.color}15`, // soft background glow
                  color: label.color,
                  border: `1px solid ${label.color}25`
                }}
              >
                {label.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Task Title */}
      <h3 className="task-card-title">{task.title}</h3>

      {/* Task Description snippet */}
      {task.description && (
        <p className="task-card-desc">{task.description}</p>
      )}

      {/* Footer Metrics */}
      <div className="task-card-footer">
        <div className="task-meta-left">
          {/* Priority Pill */}
          <span className={`badge badge-${task.priority}`}>
            {task.priority}
          </span>

          {/* Due date marker */}
          {dueFeedback && (
            <div className={`due-indicator ${dueFeedback.urgency}`}>
              {dueFeedback.urgency === 'overdue' ? (
                <AlertTriangle size={12} />
              ) : dueFeedback.urgency === 'due-soon' ? (
                <Clock size={12} />
              ) : (
                <Calendar size={12} />
              )}
              <span>{dueFeedback.text}</span>
            </div>
          )}
        </div>

        {/* Right side Metadata: Assignee and Comment Count */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {taskCommentsCount > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
              <MessageSquare size={12} />
              <span>{taskCommentsCount}</span>
            </div>
          )}

          {assignee ? (
            <div
              className="avatar-circle"
              style={{ backgroundColor: assignee.avatarColor }}
              title={`Assigned to ${assignee.name}`}
            >
              {getInitials(assignee.name)}
            </div>
          ) : (
            <div
              className="avatar-circle"
              style={{
                backgroundColor: 'transparent',
                border: '1px dashed var(--border-dim)',
                color: 'var(--text-muted)'
              }}
              title="Unassigned"
            >
              —
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
