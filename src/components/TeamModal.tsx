import React, { useEffect, useRef, useState } from 'react';
import { Check, Pencil, Trash2, UserPlus, Users, X } from 'lucide-react';
import { useWorkspace } from '../store/StorageContext';

interface TeamModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PALETTE_COLORS = [
  '#2563eb',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#e11d48',
  '#0891b2',
  '#ea580c',
];

const focusableSelector =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

export const TeamModal: React.FC<TeamModalProps> = ({ isOpen, onClose }) => {
  const workspace = useWorkspace();
  const { addMember, deleteMember, members, updateMember } = workspace;
  const [name, setName] = useState('');
  const [selectedColor, setSelectedColor] = useState(PALETTE_COLORS[0]);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(PALETTE_COLORS[0]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [formError, setFormError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setConfirmDeleteId(null);
    setEditingId(null);
    setFormError('');
    setStatusMessage('');
    window.requestAnimationFrame(() => nameInputRef.current?.focus());

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const target = event.target;
        if (target instanceof HTMLElement && target.closest('.management-edit-row')) {
          return;
        }
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!dialogRef.current.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
        return;
      }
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
      previousFocusRef.current?.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !dialogRef.current) return;
    window.requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const activeElement = document.activeElement;
      if (activeElement instanceof HTMLElement && dialog.contains(activeElement)) return;
      dialog.querySelector<HTMLElement>(focusableSelector)?.focus();
    });
  }, [confirmDeleteId, editingId, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName || isSaving) return;

    setIsSaving(true);
    setFormError('');
    setStatusMessage('');
    try {
      await addMember(trimmedName, selectedColor);
      setName('');
      setStatusMessage(`${trimmedName} was added to the team.`);
      window.requestAnimationFrame(() => nameInputRef.current?.focus());
    } catch {
      setFormError('The teammate could not be added. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (memberId: string, memberName: string) => {
    setDeletingId(memberId);
    setFormError('');
    setStatusMessage('');
    try {
      await deleteMember(memberId);
      setStatusMessage(`${memberName} was removed from the team.`);
      setConfirmDeleteId(null);
    } catch {
      setFormError('The teammate could not be removed. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const startEditing = (memberId: string, memberName: string, avatarColor: string) => {
    setConfirmDeleteId(null);
    setEditingId(memberId);
    setEditName(memberName);
    setEditColor(avatarColor);
  };

  const handleUpdate = async (memberId: string) => {
    const trimmedName = editName.trim();
    if (!trimmedName || isUpdating) return;
    setIsUpdating(true);
    setFormError('');
    setStatusMessage('');
    try {
      await updateMember(memberId, {
        name: trimmedName,
        avatarColor: editColor,
      });
      setStatusMessage(`${trimmedName} was updated.`);
      setEditingId(null);
    } catch {
      setFormError('The teammate could not be updated. Please try again.');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div
      className="modal-backdrop active"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal-container"
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-modal-title"
      >
        <header className="modal-header">
          <div className="modal-heading">
            <span className="modal-icon" aria-hidden="true">
              <Users size={20} />
            </span>
            <div>
              <p className="eyebrow">Workspace settings</p>
              <h2 id="team-modal-title">Manage team</h2>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close team manager"
          >
            <X size={21} aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <section className="modal-form-section" aria-labelledby="add-member-heading">
              <div className="section-heading-row">
                <h3 id="add-member-heading">Add teammate</h3>
                <span>{members.length} total</span>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="member-name">
                  Full name
                </label>
                <input
                  ref={nameInputRef}
                  id="member-name"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Liam Chen"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  maxLength={80}
                  required
                />
              </div>

              <fieldset className="form-group">
                <legend className="form-label">Avatar color</legend>
                <div className="color-picker-grid">
                  {PALETTE_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      className={`color-option ${selectedColor === color ? 'selected' : ''}`}
                      style={{ backgroundColor: color }}
                      onClick={() => setSelectedColor(color)}
                      aria-label={`Use color ${color}`}
                      aria-pressed={selectedColor === color}
                    />
                  ))}
                </div>
              </fieldset>

              {formError && (
                <div className="inline-error" role="alert">
                  {formError}
                </div>
              )}
              <div className="form-status" aria-live="polite">
                {statusMessage}
              </div>
            </section>

            <section className="management-list-section" aria-labelledby="active-team-heading">
              <h3 id="active-team-heading">Current team</h3>
              {members.length ? (
                <ul className="management-list">
                  {members.map((member) => (
                    <li key={member.id} className="management-list-item">
                      {editingId === member.id ? (
                        <div className="management-edit-row">
                          <label className="sr-only" htmlFor={`edit-member-${member.id}`}>
                            Teammate name
                          </label>
                          <input
                            id={`edit-member-${member.id}`}
                            className="management-edit-input"
                            value={editName}
                            onChange={(event) => setEditName(event.target.value)}
                            maxLength={80}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                void handleUpdate(member.id);
                              }
                              if (event.key === 'Escape') {
                                event.preventDefault();
                                event.stopPropagation();
                                setEditingId(null);
                              }
                            }}
                            autoFocus
                          />
                          <label className="sr-only" htmlFor={`edit-member-color-${member.id}`}>
                            Avatar color
                          </label>
                          <input
                            id={`edit-member-color-${member.id}`}
                            className="management-color-input"
                            type="color"
                            value={editColor}
                            onChange={(event) => setEditColor(event.target.value)}
                          />
                          <button
                            type="button"
                            className="icon-success-button"
                            onClick={() => handleUpdate(member.id)}
                            disabled={!editName.trim() || isUpdating}
                            aria-label={`Save changes to ${member.name}`}
                          >
                            <Check size={17} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => setEditingId(null)}
                            disabled={isUpdating}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="management-item-identity">
                            <span
                              className="avatar-circle"
                              style={{ backgroundColor: member.avatarColor }}
                              aria-hidden="true"
                            >
                              {member.name
                                .split(/\s+/)
                                .map((part) => part[0])
                                .slice(0, 2)
                                .join('')}
                            </span>
                            <span>{member.name}</span>
                          </div>
                          {confirmDeleteId === member.id ? (
                          <div className="management-delete-confirm">
                            <span>Remove?</span>
                            <button
                              type="button"
                              className="danger-button"
                              onClick={() => handleDelete(member.id, member.name)}
                              disabled={deletingId === member.id}
                            >
                              {deletingId === member.id ? 'Removing…' : 'Yes'}
                            </button>
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={deletingId === member.id}
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <div className="management-item-actions">
                            <button
                              type="button"
                              className="icon-edit-button"
                              onClick={() =>
                                startEditing(
                                  member.id,
                                  member.name,
                                  member.avatarColor,
                                )
                              }
                              aria-label={`Edit ${member.name}`}
                            >
                              <Pencil size={16} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="icon-danger-button"
                              onClick={() => {
                                setEditingId(null);
                                setConfirmDeleteId(member.id);
                              }}
                              aria-label={`Remove ${member.name}`}
                            >
                              <Trash2 size={17} aria-hidden="true" />
                            </button>
                          </div>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="management-empty">
                  No teammates yet. Add the first person above.
                </div>
              )}
            </section>
          </div>

          <footer className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Done
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={isSaving || !name.trim()}
            >
              <UserPlus size={17} aria-hidden="true" />
              {isSaving ? 'Adding…' : 'Add teammate'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
};
