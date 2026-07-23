import React, { useEffect, useRef, useState } from 'react';
import { Check, Pencil, Plus, Tag, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../store/StorageContext';

interface LabelsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const LABEL_PALETTE = [
  '#dc2626',
  '#ea580c',
  '#d97706',
  '#059669',
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#9333ea',
];

const focusableSelector =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

export const LabelsModal: React.FC<LabelsModalProps> = ({ isOpen, onClose }) => {
  const workspace = useWorkspace();
  const { addLabel, deleteLabel, labels, updateLabel } = workspace;
  const [name, setName] = useState('');
  const [selectedColor, setSelectedColor] = useState(LABEL_PALETTE[0]);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(LABEL_PALETTE[0]);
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
      await addLabel(trimmedName, selectedColor);
      setName('');
      setStatusMessage(`${trimmedName} was added to the label library.`);
      window.requestAnimationFrame(() => nameInputRef.current?.focus());
    } catch {
      setFormError('The label could not be created. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (labelId: string, labelName: string) => {
    setDeletingId(labelId);
    setFormError('');
    setStatusMessage('');
    try {
      await deleteLabel(labelId);
      setStatusMessage(`${labelName} was removed.`);
      setConfirmDeleteId(null);
    } catch {
      setFormError('The label could not be removed. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const startEditing = (labelId: string, labelName: string, color: string) => {
    setConfirmDeleteId(null);
    setEditingId(labelId);
    setEditName(labelName);
    setEditColor(color);
  };

  const handleUpdate = async (labelId: string) => {
    const trimmedName = editName.trim();
    if (!trimmedName || isUpdating) return;
    setIsUpdating(true);
    setFormError('');
    setStatusMessage('');
    try {
      await updateLabel(labelId, { name: trimmedName, color: editColor });
      setStatusMessage(`${trimmedName} was updated.`);
      setEditingId(null);
    } catch {
      setFormError('The label could not be updated. Please try again.');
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
        aria-labelledby="labels-modal-title"
      >
        <header className="modal-header">
          <div className="modal-heading">
            <span className="modal-icon" aria-hidden="true">
              <Tag size={20} />
            </span>
            <div>
              <p className="eyebrow">Workspace settings</p>
              <h2 id="labels-modal-title">Manage labels</h2>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close label manager"
          >
            <X size={21} aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <section className="modal-form-section" aria-labelledby="create-label-heading">
              <div className="section-heading-row">
                <h3 id="create-label-heading">Create label</h3>
                <span>{labels.length} total</span>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="label-name">
                  Label name
                </label>
                <input
                  ref={nameInputRef}
                  id="label-name"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Art asset"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={60}
                  required
                />
              </div>

              <fieldset className="form-group">
                <legend className="form-label">Label color</legend>
                <div className="color-picker-grid">
                  {LABEL_PALETTE.map((color) => (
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

            <section className="management-list-section" aria-labelledby="label-library-heading">
              <h3 id="label-library-heading">Label library</h3>
              {labels.length ? (
                <ul className="management-list">
                  {labels.map((label) => (
                    <li key={label.id} className="management-list-item">
                      {editingId === label.id ? (
                        <div className="management-edit-row">
                          <label className="sr-only" htmlFor={`edit-label-${label.id}`}>
                            Label name
                          </label>
                          <input
                            id={`edit-label-${label.id}`}
                            className="management-edit-input"
                            value={editName}
                            onChange={(event) => setEditName(event.target.value)}
                            maxLength={60}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                void handleUpdate(label.id);
                              }
                              if (event.key === 'Escape') {
                                event.preventDefault();
                                event.stopPropagation();
                                setEditingId(null);
                              }
                            }}
                            autoFocus
                          />
                          <label className="sr-only" htmlFor={`edit-label-color-${label.id}`}>
                            Label color
                          </label>
                          <input
                            id={`edit-label-color-${label.id}`}
                            className="management-color-input"
                            type="color"
                            value={editColor}
                            onChange={(event) => setEditColor(event.target.value)}
                          />
                          <button
                            type="button"
                            className="icon-success-button"
                            onClick={() => handleUpdate(label.id)}
                            disabled={!editName.trim() || isUpdating}
                            aria-label={`Save changes to ${label.name}`}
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
                              className="label-swatch"
                              style={{ backgroundColor: label.color }}
                              aria-hidden="true"
                            />
                            <span>{label.name}</span>
                          </div>
                          {confirmDeleteId === label.id ? (
                          <div className="management-delete-confirm">
                            <span>Delete?</span>
                            <button
                              type="button"
                              className="danger-button"
                              onClick={() => handleDelete(label.id, label.name)}
                              disabled={deletingId === label.id}
                            >
                              {deletingId === label.id ? 'Deleting…' : 'Yes'}
                            </button>
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={deletingId === label.id}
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
                                startEditing(label.id, label.name, label.color)
                              }
                              aria-label={`Edit ${label.name} label`}
                            >
                              <Pencil size={16} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="icon-danger-button"
                              onClick={() => {
                                setEditingId(null);
                                setConfirmDeleteId(label.id);
                              }}
                              aria-label={`Delete ${label.name} label`}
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
                  No labels yet. Create the first one above.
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
              <Plus size={17} aria-hidden="true" />
              {isSaving ? 'Creating…' : 'Create label'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
};
