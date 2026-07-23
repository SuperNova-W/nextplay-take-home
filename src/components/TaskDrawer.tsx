import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Check, Send, Trash2, UserRound, X } from 'lucide-react';
import { useWorkspace } from '../store/StorageContext';
import type { EditableTaskUpdates, TaskPriority, TaskStatus } from '../types';

interface TaskDrawerProps {
  taskId: string | null;
  onClose: () => void;
}

const focusableSelector =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

const getInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase();

export const TaskDrawer: React.FC<TaskDrawerProps> = ({ taskId, onClose }) => {
  const {
    tasks,
    members,
    labels,
    updateTask,
    deleteTask,
    addComment,
    getCommentsForTask,
    getActivitiesForTask,
  } = useWorkspace();
  const task = tasks.find((candidate) => candidate.id === taskId) ?? null;
  const activeTaskId = task?.id;
  const activeTaskTitle = task?.title;
  const activeTaskDescription = task?.description;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [newComment, setNewComment] = useState('');
  const [commenterId, setCommenterId] = useState('me');
  const [pendingSaveCount, setPendingSaveCount] = useState(0);
  const [isPosting, setIsPosting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [localError, setLocalError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const loadedTaskIdRef = useRef<string | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isSaving = pendingSaveCount > 0;

  const requestClose = () => {
    const activeElement = document.activeElement;
    if (
      activeElement instanceof HTMLElement &&
      panelRef.current?.contains(activeElement)
    ) {
      activeElement.blur();
    }
    window.setTimeout(() => onCloseRef.current(), 0);
  };

  useEffect(() => {
    if (!activeTaskId) {
      loadedTaskIdRef.current = null;
      return;
    }
    if (loadedTaskIdRef.current === activeTaskId) return;
    loadedTaskIdRef.current = activeTaskId;
    setTitle(activeTaskTitle ?? '');
    setDescription(activeTaskDescription ?? '');
    setNewComment('');
    setConfirmDelete(false);
    setLocalError('');
    setSavedMessage('');
  }, [activeTaskDescription, activeTaskId, activeTaskTitle]);

  useEffect(() => {
    if (!activeTaskId) return;

    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    window.requestAnimationFrame(() => titleInputRef.current?.focus());

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        const activeElement = document.activeElement;
        if (
          activeElement instanceof HTMLElement &&
          panelRef.current?.contains(activeElement)
        ) {
          activeElement.blur();
        }
        window.setTimeout(() => onCloseRef.current(), 0);
        return;
      }

      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(focusableSelector),
      );
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocusedRef.current?.focus();
    };
  }, [activeTaskId]);

  if (!task) return null;

  const assigneeIds = Array.isArray(task.assigneeIds)
    ? task.assigneeIds
    : task.assigneeId
      ? [task.assigneeId]
      : [];
  const commentsFeed = getCommentsForTask(task.id);
  const activitiesFeed = getActivitiesForTask(task.id);

  const saveUpdate = async (updates: EditableTaskUpdates, successMessage = 'Saved') => {
    setPendingSaveCount((count) => count + 1);
    setLocalError('');
    setSavedMessage('');
    try {
      await updateTask(task.id, updates);
      setSavedMessage(successMessage);
    } catch {
      setLocalError('Your changes could not be saved. Please try again.');
    } finally {
      setPendingSaveCount((count) => Math.max(0, count - 1));
    }
  };

  const handleTitleBlur = async () => {
    const nextTitle = title.trim();
    if (!nextTitle) {
      setTitle(task.title);
      setLocalError('A task title is required.');
      return;
    }
    if (nextTitle !== task.title) {
      setTitle(nextTitle);
      await saveUpdate({ title: nextTitle });
    }
  };

  const handleDescriptionBlur = async () => {
    if (description !== (task.description ?? '')) {
      await saveUpdate({ description });
    }
  };

  const handleAssigneeToggle = async (memberId: string) => {
    const nextAssigneeIds = assigneeIds.includes(memberId)
      ? assigneeIds.filter((id) => id !== memberId)
      : [...assigneeIds, memberId];

    await saveUpdate(
      {
        assigneeIds: nextAssigneeIds,
        assigneeId: nextAssigneeIds[0] ?? null,
      },
      nextAssigneeIds.length ? 'Assignees updated' : 'Task is unassigned',
    );
  };

  const handleLabelToggle = async (labelId: string) => {
    const activeLabels = task.labels ?? [];
    const nextLabels = activeLabels.includes(labelId)
      ? activeLabels.filter((id) => id !== labelId)
      : [...activeLabels, labelId];
    await saveUpdate({ labels: nextLabels }, 'Labels updated');
  };

  const handlePostComment = async (event: React.FormEvent) => {
    event.preventDefault();
    const content = newComment.trim();
    if (!content || isPosting) return;

    setIsPosting(true);
    setLocalError('');
    try {
      await addComment(
        task.id,
        commenterId === 'me' ? null : commenterId,
        content,
      );
      setNewComment('');
    } catch {
      setLocalError('Your comment could not be posted. Please try again.');
    } finally {
      setIsPosting(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setLocalError('');
    try {
      await deleteTask(task.id);
      onClose();
    } catch {
      setLocalError('The task could not be deleted. Please try again.');
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="drawer-backdrop active"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        ref={panelRef}
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-drawer-heading"
        aria-describedby="task-drawer-help"
      >
        <header className="drawer-header">
          <div>
            <p className="eyebrow">Task details</p>
            <h2 id="task-drawer-heading" className="sr-only">
              Edit {task.title}
            </h2>
            <div className="drawer-badges" aria-label="Task summary">
              <span className={`badge badge-${task.priority}`}>
                {task.priority} priority
              </span>
              <span className={`status-pill status-${task.status}`}>
                {task.status.replace('_', ' ')}
              </span>
            </div>
          </div>

          <div className="drawer-header-actions">
            {confirmDelete ? (
              <div className="delete-confirmation" role="group" aria-label="Confirm deletion">
                <span>Delete this task?</span>
                <button
                  type="button"
                  className="danger-button"
                  onClick={handleDelete}
                  disabled={isDeleting}
                >
                  {isDeleting ? 'Deleting…' : 'Yes, delete'}
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={isDeleting}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="delete-task-button"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={16} aria-hidden="true" />
                Delete
              </button>
            )}
            <button
              type="button"
              className="drawer-close-btn"
              onClick={requestClose}
              aria-label="Close task details"
            >
              <X size={21} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="drawer-content">
          <div className="drawer-main-pane">
            <p id="task-drawer-help" className="sr-only">
              Changes to task fields save when you leave the field.
            </p>

            <div className="task-title-field">
              <label className="sr-only" htmlFor="drawer-task-title">
                Task title
              </label>
              <input
                ref={titleInputRef}
                id="drawer-task-title"
                type="text"
                className="drawer-task-title-input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onBlur={handleTitleBlur}
                maxLength={200}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
                placeholder="Task title"
              />
              <div className="save-status" aria-live="polite">
                {isSaving ? (
                  'Saving…'
                ) : savedMessage ? (
                  <>
                    <Check size={14} aria-hidden="true" /> {savedMessage}
                  </>
                ) : (
                  'Changes save automatically'
                )}
              </div>
            </div>

            {localError && (
              <div className="inline-error" role="alert">
                {localError}
              </div>
            )}

            <section aria-labelledby="description-heading">
              <h3 id="description-heading" className="drawer-section-title">
                Description
              </h3>
              <label className="sr-only" htmlFor="task-description">
                Task description
              </label>
              <textarea
                id="task-description"
                className="drawer-desc-textarea"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                onBlur={handleDescriptionBlur}
                maxLength={10000}
                placeholder="Add goals, links, acceptance criteria, or helpful context…"
              />
            </section>

            <section className="comments-container" aria-labelledby="discussion-heading">
              <div className="section-heading-row">
                <h3 id="discussion-heading" className="drawer-section-title">
                  Discussion
                </h3>
                <span>{commentsFeed.length}</span>
              </div>

              <div className="comments-list">
                {commentsFeed.length > 0 ? (
                  commentsFeed.map((comment) => {
                    const poster = comment.memberId
                      ? members.find((member) => member.id === comment.memberId)
                      : null;
                    const isFormerTeammate = Boolean(comment.memberId && !poster);
                    const name = poster?.name ?? (isFormerTeammate ? 'Former teammate' : 'Workspace author');
                    const color = poster?.avatarColor ?? (isFormerTeammate ? 'var(--text-muted)' : 'var(--brand-primary)');
                    const createdAt = new Date(comment.createdAt);

                    return (
                      <article key={comment.id} className="comment-card">
                        <header className="comment-card-header">
                          <div className="comment-author-info">
                            <span
                              className="avatar-circle"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            >
                              {getInitials(name)}
                            </span>
                            <span className="comment-author-name">{name}</span>
                          </div>
                          <time
                            className="comment-timestamp"
                            dateTime={comment.createdAt}
                          >
                            {createdAt.toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}{' '}
                            at{' '}
                            {createdAt.toLocaleTimeString(undefined, {
                              hour: 'numeric',
                              minute: '2-digit',
                            })}
                          </time>
                        </header>
                        <p className="comment-text">{comment.content}</p>
                      </article>
                    );
                  })
                ) : (
                  <div className="comments-empty">
                    No comments yet. Start the conversation below.
                  </div>
                )}
              </div>

              <form onSubmit={handlePostComment} className="comment-composer">
                <label className="sr-only" htmlFor="comment-author">
                  Comment as
                </label>
                <select
                  id="comment-author"
                  value={commenterId}
                  onChange={(event) => setCommenterId(event.target.value)}
                  aria-label="Comment as"
                >
                  <option value="me">Me</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </select>

                <label className="sr-only" htmlFor="new-comment">
                  Add a comment
                </label>
                <input
                  id="new-comment"
                  type="text"
                  className="comment-input-field"
                  placeholder="Leave an update or ask a question…"
                  value={newComment}
                  onChange={(event) => setNewComment(event.target.value)}
                  maxLength={5000}
                />
                <button
                  type="submit"
                  className="comment-send-btn"
                  disabled={!newComment.trim() || isPosting}
                  aria-label={isPosting ? 'Posting comment' : 'Post comment'}
                >
                  <Send size={17} aria-hidden="true" />
                </button>
              </form>
            </section>

            <section className="activity-timeline" aria-labelledby="activity-heading">
              <h3 id="activity-heading" className="drawer-section-title">
                Activity
              </h3>
              {activitiesFeed.length ? (
                <ol className="activity-list">
                  {activitiesFeed.map((activity) => {
                    const createdAt = new Date(activity.createdAt);
                    return (
                      <li key={activity.id} className="activity-item">
                        <span className="activity-circle" aria-hidden="true" />
                        <div>
                          <p className="activity-text">{activity.details}</p>
                          <time
                            className="activity-time"
                            dateTime={activity.createdAt}
                          >
                            {createdAt.toLocaleDateString()}{' '}
                            {createdAt.toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </time>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="activity-empty">No activity recorded yet.</p>
              )}
            </section>
          </div>

          <aside className="drawer-info-sidebar" aria-label="Task properties">
            <div className="meta-field">
              <label className="meta-field-label" htmlFor="task-stage">
                Stage
              </label>
              <div className="drawer-meta-value-container">
                <select
                  id="task-stage"
                  className="drawer-meta-select"
                  value={task.status}
                  disabled={isSaving}
                  onChange={(event) =>
                    saveUpdate(
                      { status: event.target.value as TaskStatus },
                      'Stage updated',
                    )
                  }
                >
                  <option value="todo">To do</option>
                  <option value="in_progress">In progress</option>
                  <option value="in_review">In review</option>
                  <option value="done">Done</option>
                </select>
              </div>
            </div>

            <div className="meta-field">
              <label className="meta-field-label" htmlFor="task-priority">
                Priority
              </label>
              <div className="drawer-meta-value-container">
                <select
                  id="task-priority"
                  className="drawer-meta-select"
                  value={task.priority}
                  disabled={isSaving}
                  onChange={(event) =>
                    saveUpdate(
                      { priority: event.target.value as TaskPriority },
                      'Priority updated',
                    )
                  }
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>

            <fieldset className="meta-field">
              <legend className="meta-field-label">
                <UserRound size={15} aria-hidden="true" />
                Assignees
              </legend>
              <div className="assignee-options">
                {members.length ? (
                  members.map((member) => (
                    <label key={member.id} className="check-option">
                      <input
                        type="checkbox"
                        checked={assigneeIds.includes(member.id)}
                        disabled={isSaving}
                        onChange={() => handleAssigneeToggle(member.id)}
                      />
                      <span
                        className="avatar-circle"
                        style={{ backgroundColor: member.avatarColor }}
                        aria-hidden="true"
                      >
                        {getInitials(member.name)}
                      </span>
                      <span>{member.name}</span>
                    </label>
                  ))
                ) : (
                  <p className="meta-empty">Add teammates to assign this task.</p>
                )}
              </div>
            </fieldset>

            <div className="meta-field">
              <label className="meta-field-label" htmlFor="task-due-date">
                <Calendar size={15} aria-hidden="true" />
                Due date
              </label>
              <div className="drawer-meta-value-container">
                <input
                  id="task-due-date"
                  type="date"
                  className="drawer-meta-select"
                  value={task.dueDate ?? ''}
                  disabled={isSaving}
                  onChange={(event) =>
                    saveUpdate(
                      { dueDate: event.target.value || undefined },
                      event.target.value ? 'Due date updated' : 'Due date removed',
                    )
                  }
                />
              </div>
            </div>

            <fieldset className="meta-field">
              <legend className="meta-field-label">Labels</legend>
              <div className="label-options">
                {labels.length ? (
                  labels.map((label) => {
                    const isSelected = (task.labels ?? []).includes(label.id);
                    return (
                      <label
                        key={label.id}
                        className={`check-option label-option ${isSelected ? 'is-selected' : ''}`}
                        style={
                          {
                            '--label-color': label.color,
                          } as React.CSSProperties
                        }
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isSaving}
                          onChange={() => handleLabelToggle(label.id)}
                        />
                        <span className="label-color-dot" aria-hidden="true" />
                        <span>{label.name}</span>
                      </label>
                    );
                  })
                ) : (
                  <p className="meta-empty">No labels have been created yet.</p>
                )}
              </div>
            </fieldset>
          </aside>
        </div>
      </div>
    </div>
  );
};
