import React, { useState } from 'react';
import { X, Tag } from 'lucide-react';
import { useWorkspace } from '../store/StorageContext';

interface LabelsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const LABEL_PALETTE = [
  '#ef4444', // Red
  '#f97316', // Orange
  '#f59e0b', // Amber
  '#10b981', // Emerald
  '#3b82f6', // Blue
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#a855f7'  // Purple
];

export const LabelsModal: React.FC<LabelsModalProps> = ({ isOpen, onClose }) => {
  const { addLabel, labels } = useWorkspace();
  const [name, setName] = useState('');
  const [selectedColor, setSelectedColor] = useState(LABEL_PALETTE[0]);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSaving(true);
    try {
      await addLabel(name.trim(), selectedColor);
      setName('');
      setSelectedColor(LABEL_PALETTE[Math.floor(Math.random() * LABEL_PALETTE.length)]);
      onClose();
    } catch (err) {
      console.error('Failed to create custom label:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={`modal-backdrop ${isOpen ? 'active' : ''}`} onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Tag size={18} style={{ color: 'var(--brand-primary)' }} />
            <h2>Create Custom Label</h2>
          </div>
          <button className="modal-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            
            {/* Label Name */}
            <div className="form-group">
              <label className="form-label">Label Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Art Asset, Refactor..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
              />
            </div>

            {/* Custom Label Color Choice */}
            <div className="form-group">
              <label className="form-label">Label Color</label>
              <div className="color-picker-grid">
                {LABEL_PALETTE.map(color => (
                  <div
                    key={color}
                    className={`color-option ${selectedColor === color ? 'selected' : ''}`}
                    style={{ backgroundColor: color }}
                    onClick={() => setSelectedColor(color)}
                  />
                ))}
              </div>
            </div>

            {/* Active labels list */}
            <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--border-dim)' }}>
              <span className="form-label">Available Labels ({labels.length})</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px', maxHeight: '120px', overflowY: 'auto' }}>
                {labels.map(label => (
                  <span
                    key={label.id}
                    className="label-pill"
                    style={{
                      backgroundColor: `${label.color}15`,
                      color: label.color,
                      border: `1px solid ${label.color}25`,
                      fontSize: '0.75rem',
                      padding: '4px 10px',
                      borderRadius: '4px'
                    }}
                  >
                    {label.name}
                  </span>
                ))}
              </div>
            </div>

          </div>

          {/* Footer Actions */}
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={isSaving}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={isSaving}>
              {isSaving ? 'Creating...' : 'Create Label'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
