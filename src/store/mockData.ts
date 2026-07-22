import type { TeamMember, TaskLabel, Task } from '../types';

export const initialMembers: TeamMember[] = [
  { id: 'm-1', name: 'Alex Rivera', avatarColor: '#3b82f6' }, // Blue
  { id: 'm-2', name: 'Sophia Kim', avatarColor: '#ec4899' },  // Pink
  { id: 'm-3', name: 'Marcus Vance', avatarColor: '#10b981' }, // Emerald
  { id: 'm-4', name: 'Liam Chen', avatarColor: '#f59e0b' },    // Amber
];

export const initialLabels: TaskLabel[] = [
  { id: 'l-1', name: 'Bug', color: '#ef4444' },         // Red
  { id: 'l-2', name: 'Feature', color: '#3b82f6' },     // Blue
  { id: 'l-3', name: 'Core Engine', color: '#8b5cf6' }, // Purple
  { id: 'l-4', name: 'Art Asset', color: '#ec4899' },   // Pink
  { id: 'l-5', name: 'Optimization', color: '#10b981' } // Emerald
];

export const initialTasks: Task[] = [
  {
    id: 't-1',
    title: 'Fix vertex skinning glitch on player avatar mesh',
    description: 'During character idle animations, the right shoulder vertex collapses when holding a heavy weapon. Needs proper weight re-painting in Blender and engine export verification.',
    status: 'todo',
    priority: 'high',
    dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0], // Tomorrow
    assigneeId: 'm-1',
    labels: ['l-1', 'l-4'],
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString()
  },
  {
    id: 't-2',
    title: 'Implement peer-to-peer multiplayer lobby matchmaking',
    description: 'Create a room discovery server connection, handle guest lobby listings, and write fallback STUN/TURN connection protocol logic for NAT bypass.',
    status: 'in_progress',
    priority: 'high',
    dueDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    assigneeId: 'm-3',
    labels: ['l-2', 'l-3'],
    createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString()
  },
  {
    id: 't-3',
    title: 'Optimize particle system draw calls on mobile devices',
    description: 'Profile GPU memory allocation during fireball explosion cascades. Reduce max particle count and implement texture atlas atlasing to merge batch draw calls into a single state change.',
    status: 'in_review',
    priority: 'normal',
    dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    assigneeId: 'm-4',
    labels: ['l-5'],
    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString()
  },
  {
    id: 't-4',
    title: 'Draft technical design document for inventory scaling',
    description: 'Write specifications on how inventory item states are saved, synchronized with database JSON logs, and how item slot upgrades scale visually across multiple UI aspect ratios.',
    status: 'done',
    priority: 'low',
    dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // Overdue but marked done (should be styled as complete)
    assigneeId: 'm-2',
    labels: ['l-2'],
    createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString()
  },
  {
    id: 't-5',
    title: 'Design UI theme draft for level-selection menu',
    description: 'Create high-fidelity wireframes in Figma featuring glassmorphic level cards, neon retro borders, and interactive level completion statistics.',
    status: 'todo',
    priority: 'normal',
    dueDate: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    assigneeId: 'm-2',
    labels: ['l-4'],
    createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString()
  }
];
