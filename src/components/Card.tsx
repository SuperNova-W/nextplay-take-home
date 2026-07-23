import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  MessageSquare,
  UserRound,
} from 'lucide-react';
import type { Task, TaskLabel, TaskStatus } from '../types';
import { useWorkspace } from '../store/StorageContext';
import { differenceInCalendarDays } from '../utils/date';

interface CardProps {
  task: Task;
  onSelect: () => void;
}

type CompatibleTask = Task & {
  assigneeIds?: string[];
  assigneeId?: string | null;
};

const getInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase();

export const Card: React.FC<CardProps> = ({ task, onSelect }) => {
  const { members, labels, comments, moveTask } = useWorkspace();
  const [isLocalDragging, setIsLocalDragging] = useState(false);
  const [isMoving, setIsMoving] = useState(false);

  const compatibleTask = task as CompatibleTask;
  const assigneeIds = Array.isArray(compatibleTask.assigneeIds)
    ? compatibleTask.assigneeIds
    : compatibleTask.assigneeId
      ? [compatibleTask.assigneeId]
      : [];
  const assignees = assigneeIds
    .map((id) => members.find((member) => member.id === id))
    .filter((member): member is (typeof members)[number] => Boolean(member));
  const cardLabels = (task.labels ?? [])
    .map((labelId) => labels.find((label) => label.id === labelId))
    .filter((label): label is TaskLabel => Boolean(label));
  const taskCommentsCount = comments.filter(
    (comment) => comment.taskId === task.id,
  ).length;

  const dueFeedback = React.useMemo(() => {
    if (!task.dueDate) return null;
    if (task.status === 'done') {
      return { text: task.dueDate, urgency: 'done' as const };
    }

    const due = new Date(`${task.dueDate}T00:00:00`);
    const diffDays = differenceInCalendarDays(task.dueDate);

    if (diffDays < 0) {
      return {
        text: `${Math.abs(diffDays)}d overdue`,
        urgency: 'overdue' as const,
      };
    }
    if (diffDays === 0) {
      return { text: 'Due today', urgency: 'due-soon' as const };
    }
    if (diffDays === 1) {
      return { text: 'Due tomorrow', urgency: 'due-soon' as const };
    }
    if (diffDays <= 3) {
      return { text: `Due in ${diffDays}d`, urgency: 'due-soon' as const };
    }

    return {
      text: due.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
      urgency: 'normal' as const,
    };
  }, [task.dueDate, task.status]);

  const accessibleSummary = [
    `Open task: ${task.title}`,
    `${task.priority} priority`,
    cardLabels.length
      ? `Labels: ${cardLabels.map((label) => label.name).join(', ')}`
      : 'No labels',
    dueFeedback ? `Due: ${dueFeedback.text}` : 'No due date',
    assignees.length
      ? `Assigned to ${assignees.map((member) => member.name).join(', ')}`
      : 'Unassigned',
    `${taskCommentsCount} ${taskCommentsCount === 1 ? 'comment' : 'comments'}`,
  ].join('. ');

  const handleDragStart = (event: React.DragEvent) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', task.id);
    window.requestAnimationFrame(() => setIsLocalDragging(true));
  };

  const handleStatusChange = async (
    event: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    event.stopPropagation();
    const destination = event.target.value as TaskStatus;
    if (destination === task.status) return;

    setIsMoving(true);
    try {
      await moveTask(task.id, destination);
    } catch {
      // StorageContext exposes the actionable sync error in the global banner.
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <article
      className={`task-card ${isLocalDragging ? 'is-dragging' : ''}`}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={() => setIsLocalDragging(false)}
    >
      <button
        type="button"
        className="task-card-open"
        onClick={onSelect}
        aria-label={accessibleSummary}
      >
        {cardLabels.length > 0 && (
          <div className="task-card-labels" aria-label="Labels">
            {cardLabels.map((label) => (
              <span
                key={label.id}
                className="label-pill"
                style={
                  {
                    '--label-color': label.color,
                  } as React.CSSProperties
                }
              >
                {label.name}
              </span>
            ))}
          </div>
        )}

        <h3 className="task-card-title">{task.title}</h3>
        {task.description && (
          <p className="task-card-desc">{task.description}</p>
        )}

        <div className="task-card-footer">
          <div className="task-meta-left">
            <span className={`badge badge-${task.priority}`}>
              {task.priority}
            </span>
            {dueFeedback && (
              <span className={`due-indicator ${dueFeedback.urgency}`}>
                {dueFeedback.urgency === 'overdue' ? (
                  <AlertTriangle size={14} aria-hidden="true" />
                ) : dueFeedback.urgency === 'due-soon' ? (
                  <Clock size={14} aria-hidden="true" />
                ) : (
                  <Calendar size={14} aria-hidden="true" />
                )}
                {dueFeedback.text}
              </span>
            )}
          </div>

          <div className="task-card-people">
            {taskCommentsCount > 0 && (
              <span
                className="comment-count"
                aria-label={`${taskCommentsCount} comments`}
              >
                <MessageSquare size={14} aria-hidden="true" />
                {taskCommentsCount}
              </span>
            )}
            <span
              className="avatar-stack"
              aria-label={
                assignees.length
                  ? `Assigned to ${assignees.map((member) => member.name).join(', ')}`
                  : 'Unassigned'
              }
            >
              {assignees.length ? (
                <>
                  {assignees.slice(0, 2).map((assignee) => (
                    <span
                      key={assignee.id}
                      className="avatar-circle"
                      style={{ backgroundColor: assignee.avatarColor }}
                      aria-hidden="true"
                    >
                      {getInitials(assignee.name)}
                    </span>
                  ))}
                  {assignees.length > 2 && (
                    <span className="avatar-circle avatar-more" aria-hidden="true">
                      +{assignees.length - 2}
                    </span>
                  )}
                </>
              ) : (
                <span className="avatar-circle avatar-unassigned" aria-hidden="true">
                  <UserRound size={14} />
                </span>
              )}
            </span>
          </div>
        </div>
      </button>

      <div className="card-stage-control">
        <label htmlFor={`card-stage-${task.id}`}>Stage</label>
        <select
          id={`card-stage-${task.id}`}
          value={task.status}
          onChange={handleStatusChange}
          disabled={isMoving}
          aria-label={`Move ${task.title} to another stage`}
        >
          <option value="todo">To do</option>
          <option value="in_progress">In progress</option>
          <option value="in_review">In review</option>
          <option value="done">Done</option>
        </select>
      </div>
    </article>
  );
};
