import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../types'
import { Card } from './Card'

const workspaceMocks = vi.hoisted(() => ({
  moveTask: vi.fn(),
}))

vi.mock('../store/StorageContext', () => ({
  useWorkspace: () => ({
    members: [
      { id: 'member-1', name: 'Avery Chen', avatarColor: '#7c3aed' },
      { id: 'member-2', name: 'Jordan Lee', avatarColor: '#0ea5e9' },
    ],
    labels: [{ id: 'label-1', name: 'Design', color: '#f97316' }],
    comments: [{ id: 'comment-1', taskId: 'task-1' }],
    moveTask: workspaceMocks.moveTask,
  }),
}))

const task: Task = {
  id: 'task-1',
  title: 'Polish onboarding',
  description: 'Tighten the first-run flow.',
  status: 'todo',
  priority: 'high',
  assigneeIds: ['member-1', 'member-2'],
  labels: ['label-1'],
  createdAt: '2026-07-23T12:00:00.000Z',
}

describe('Card', () => {
  beforeEach(() => {
    workspaceMocks.moveTask.mockReset()
    workspaceMocks.moveTask.mockResolvedValue(undefined)
  })

  it('exposes the task and assignment details accessibly', () => {
    render(<Card task={task} onSelect={vi.fn()} />)

    expect(
      screen.getByRole('button', {
        name: /Polish onboarding.*high priority.*Labels: Design.*Assigned to Avery Chen, Jordan Lee.*1 comment/s,
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('Design')).toBeInTheDocument()
    expect(screen.getByLabelText('1 comments')).toBeInTheDocument()
    expect(
      screen.getByLabelText('Assigned to Avery Chen, Jordan Lee'),
    ).toBeInTheDocument()
  })

  it('opens the task and supports non-drag status movement', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<Card task={task} onSelect={onSelect} />)

    await user.click(
      screen.getByRole('button', {
        name: /Polish onboarding.*high priority.*Labels: Design.*Assigned to Avery Chen, Jordan Lee.*1 comment/s,
      }),
    )
    expect(onSelect).toHaveBeenCalledOnce()

    await user.selectOptions(
      screen.getByRole('combobox', {
        name: 'Move Polish onboarding to another stage',
      }),
      'in_review',
    )
    expect(workspaceMocks.moveTask).toHaveBeenCalledWith('task-1', 'in_review')
  })
})
