import React, { useState, useEffect } from 'react';
import { X, Send, User, Calendar } from 'lucide-react';
import { useWorkspace } from '../store/StorageContext';
import type { TaskStatus, TaskPriority } from '../types';

interface TaskDrawerProps {
  taskId: string | null;
  onClose: () => void;
}

export const TaskDrawer: React.FC<TaskDrawerProps> = ({ taskId, onClose }) => {
  const {
    tasks,
    members,
    labels,
    updateTask,
    deleteTask,
    addComment,
    getCommentsForTask,
    getActivitiesForTask
  } = useWorkspace();

  const task = tasks.find(t => t.id === taskId) || null;

  // Local Form states (for instant input response, auto-saved to DB on blur)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [newComment, setNewComment] = useState('');
  const [commenterId, setCommenterId] = useState<string>('me'); // 'me' or member ID

  // Synchronize local states when active task changes
  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || '');
    }
  }, [taskId, task]);

  if (!task) return null;

  // Auto-save helpers
  const handleTitleBlur = async () => {
    if (title.trim() && title !== task.title) {
      await updateTask(task.id, { title: title.trim() });
    }
  };

  const handleDescBlur = async () => {
    if (description !== (task.description || '')) {
      await updateTask(task.id, { description });
    }
  };

  const handleStatusChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    await updateTask(task.id, { status: e.target.value as TaskStatus });
  };

  const handlePriorityChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    await updateTask(task.id, { priority: e.target.value as TaskPriority });
  };

  const handleAssigneeChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    await updateTask(task.id, { assigneeId: val === 'unassigned' ? null : val });
  };

  const handleLabelToggle = async (labelId: string) => {
    const activeLabels = task.labels || [];
    let nextLabels: string[];
    if (activeLabels.includes(labelId)) {
      nextLabels = activeLabels.filter(id => id !== labelId);
    } else {
      nextLabels = [...activeLabels, labelId];
    }
    await updateTask(task.id, { labels: nextLabels });
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    const actualMemberId = commenterId === 'me' ? null : commenterId;
    await addComment(task.id, actualMemberId, newComment.trim());
    setNewComment('');
  };

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to permanently delete this task?')) {
      await deleteTask(task.id);
      onClose();
    }
  };

  // Chronological discussions and audit feeds
  const commentsFeed = getCommentsForTask(task.id);
  const activitiesFeed = getActivitiesForTask(task.id);

  // Initials computing for commenter avatars
  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).slice(0, 2).join('');
  };

  return (
    <div className={`drawer-backdrop ${taskId ? 'active' : ''}`} onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        {/* Drawer Header Toolbar */}
        <div className="drawer-header">
          <div style={{ display: 'flex', gap: '12px' }}>
            <span className={`badge badge-${task.priority}`}>{task.priority} Priority</span>
            <span className={`badge`} style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-secondary)' }}>
              {task.status.replace('_', ' ')}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button
              onClick={handleDelete}
              style={{ fontSize: '0.85rem', color: 'var(--priority-high)', fontWeight: 600 }}
              title="Delete Task"
            >
              Delete
            </button>
            <button className="drawer-close-btn" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="drawer-content">
          {/* LEFT PANEL: Title, Description, Comments, History */}
          <div className="drawer-main-pane">
            {/* Title Field */}
            <input
              type="text"
              className="drawer-task-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={handleTitleBlur}
              placeholder="Task Title"
            />

            {/* Description Field */}
            <div>
              <h4 className="drawer-section-title">Description</h4>
              <textarea
                className="drawer-desc-textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={handleDescBlur}
                placeholder="Describe the goals, links, and details of this task..."
              />
            </div>

            {/* Discussion Thread */}
            <div className="comments-container">
              <h4 className="drawer-section-title">Discussion thread</h4>
              
              <div className="comments-list">
                {commentsFeed.length > 0 ? (
                  commentsFeed.map(comment => {
                    const poster = comment.memberId ? members.find(m => m.id === comment.memberId) : null;
                    const name = poster ? poster.name : 'You (Workspace Owner)';
                    const color = poster ? poster.avatarColor : 'var(--brand-primary)';
                    
                    return (
                      <div key={comment.id} className="comment-card">
                        <div className="comment-card-header">
                          <div className="comment-author-info">
                            <div className="avatar-circle" style={{ backgroundColor: color }}>
                              {getInitials(name)}
                            </div>
                            <span className="comment-author-name">{name}</span>
                          </div>
                          <span className="comment-timestamp">
                            {new Date(comment.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="comment-text">{comment.content}</p>
                      </div>
                    );
                  })
                ) : (
                  <div style={{ padding: '16px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    No comments yet. Start the conversation below.
                  </div>
                )}
              </div>

              {/* Comments Composer */}
              <form onSubmit={handlePostComment} className="comment-composer">
                {/* Unconventional helper: let user pick who comments to test teams! */}
                <select
                  style={{
                    fontSize: '0.75rem',
                    background: 'var(--bg-deep)',
                    border: '1px solid var(--border-dim)',
                    padding: '0 8px',
                    borderRadius: 'var(--border-radius-sm)',
                    maxWidth: '100px'
                  }}
                  value={commenterId}
                  onChange={(e) => setCommenterId(e.target.value)}
                  title="Post comment as..."
                >
                  <option value="me">Me</option>
                  {members.map(member => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  className="comment-input-field"
                  placeholder="Ask a question or leave an update..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                />
                <button type="submit" className="comment-send-btn">
                  <Send size={14} />
                </button>
              </form>
            </div>

            {/* Audit Logs Log */}
            <div className="activity-timeline">
              <h4 className="drawer-section-title">Activity history</h4>
              <div className="activity-list">
                {activitiesFeed.map(activity => (
                  <div key={activity.id} className="activity-item">
                    <div className="activity-dot-line">
                      <span className="activity-circle" />
                      <span className="activity-line-seg" />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span className="activity-text">{activity.details}</span>
                      <span className="activity-time">
                        {new Date(activity.createdAt).toLocaleDateString()} {new Date(activity.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Metadata parameters (Status, Assignee, Priority, Labels) */}
          <div className="drawer-info-sidebar">
            {/* Status */}
            <div>
              <div className="meta-field-label">Stage</div>
              <div className="drawer-meta-value-container">
                <select className="drawer-meta-select" value={task.status} onChange={handleStatusChange}>
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="in_review">In Review</option>
                  <option value="done">Done</option>
                </select>
              </div>
            </div>

            {/* Priority */}
            <div>
              <div className="meta-field-label">Priority</div>
              <div className="drawer-meta-value-container">
                <select className="drawer-meta-select" value={task.priority} onChange={handlePriorityChange}>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>

            {/* Assignee */}
            <div>
              <div className="meta-field-label">Assignee</div>
              <div className="drawer-meta-value-container">
                <User size={14} style={{ color: 'var(--text-muted)' }} />
                <select
                  className="drawer-meta-select"
                  value={task.assigneeId || 'unassigned'}
                  onChange={handleAssigneeChange}
                >
                  <option value="unassigned">Unassigned</option>
                  {members.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Due Date */}
            <div>
              <div className="meta-field-label">Due Date</div>
              <div className="drawer-meta-value-container">
                <Calendar size={14} style={{ color: 'var(--text-muted)' }} />
                <input
                  type="date"
                  className="drawer-meta-select"
                  value={task.dueDate || ''}
                  onChange={async (e) => await updateTask(task.id, { dueDate: e.target.value || undefined })}
                  style={{ colorScheme: 'dark' }}
                />
              </div>
            </div>

            {/* Labels Tags Selector */}
            <div>
              <div className="meta-field-label">Labels / Tags</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                {labels.length > 0 ? (
                  labels.map(label => {
                    const isSelected = (task.labels || []).includes(label.id);
                    return (
                      <button
                        key={label.id}
                        onClick={() => handleLabelToggle(label.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 12px',
                          borderRadius: 'var(--border-radius-sm)',
                          fontSize: '0.8rem',
                          background: isSelected ? `${label.color}15` : 'var(--bg-deep)',
                          border: `1px solid ${isSelected ? label.color : 'var(--border-dim)'}`,
                          color: isSelected ? label.color : 'var(--text-secondary)',
                          textAlign: 'left',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: label.color }} />
                          <span>{label.name}</span>
                        </div>
                        {isSelected && <span style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>✓</span>}
                      </button>
                    );
                  })
                ) : (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No labels created yet.</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
