import React, { useState } from 'react';
import { X, UserPlus } from 'lucide-react';
import { useWorkspace } from '../store/StorageContext';

interface TeamModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PALETTE_COLORS = [
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#8b5cf6', // Violet
  '#f43f5e', // Rose
  '#06b6d4', // Cyan
  '#f97316'  // Orange
];

export const TeamModal: React.FC<TeamModalProps> = ({ isOpen, onClose }) => {
  const { addMember, members } = useWorkspace();
  const [name, setName] = useState('');
  const [selectedColor, setSelectedColor] = useState(PALETTE_COLORS[0]);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSaving(true);
    try {
      await addMember(name.trim(), selectedColor);
      setName('');
      setSelectedColor(PALETTE_COLORS[Math.floor(Math.random() * PALETTE_COLORS.length)]);
      onClose();
    } catch (err) {
      console.error('Failed to create team member:', err);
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
            <UserPlus size={18} style={{ color: 'var(--brand-primary)' }} />
            <h2>Add Team Member</h2>
          </div>
          <button className="modal-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            
            {/* Name Input */}
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Liam Chen"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
              />
            </div>

            {/* Custom Avatar Color choice */}
            <div className="form-group">
              <label className="form-label">Avatar Accent Color</label>
              <div className="color-picker-grid">
                {PALETTE_COLORS.map(color => (
                  <div
                    key={color}
                    className={`color-option ${selectedColor === color ? 'selected' : ''}`}
                    style={{ backgroundColor: color }}
                    onClick={() => setSelectedColor(color)}
                  />
                ))}
              </div>
            </div>

            {/* Display list of active team members */}
            <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--border-dim)' }}>
              <span className="form-label">Active Team ({members.length})</span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px', maxHeight: '120px', overflowY: 'auto' }}>
                {members.map(member => (
                  <div
                    key={member.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '4px 10px',
                      background: 'var(--bg-deep)',
                      border: '1px solid var(--border-dim)',
                      borderRadius: 'var(--border-radius-sm)',
                      fontSize: '0.8rem'
                    }}
                  >
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: member.avatarColor }} />
                    <span>{member.name}</span>
                  </div>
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
              {isSaving ? 'Creating...' : 'Add Teammate'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
