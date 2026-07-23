import { describe, expect, it } from 'vitest'
import {
  mapActivityRow,
  mapCommentRow,
  mapLabelRow,
  mapMemberRow,
  mapTaskRow,
  normalizeAssigneeIds,
  toTaskWritePayload,
  uniqueIds,
} from './mappers'

describe('workspace row mappers', () => {
  it('maps a task and its normalized relations to the UI model', () => {
    const task = mapTaskRow(
      {
        id: 'task-1',
        title: 'Ship vertical slice',
        description: null,
        status: 'in_progress',
        priority: 'high',
        due_date: '2026-07-24',
        user_id: 'user-1',
        created_at: '2026-07-23T12:00:00.000Z',
      },
      ['member-1', 'member-1', 'member-2'],
      ['label-1', 'label-1'],
    )

    expect(task).toEqual({
      id: 'task-1',
      title: 'Ship vertical slice',
      description: '',
      status: 'in_progress',
      priority: 'high',
      dueDate: '2026-07-24',
      assigneeIds: ['member-1', 'member-2'],
      assigneeId: 'member-1',
      labels: ['label-1'],
      userId: 'user-1',
      createdAt: '2026-07-23T12:00:00.000Z',
    })
  })

  it('maps member, label, comment, and activity snake_case fields', () => {
    expect(
      mapMemberRow({
        id: 'member-1',
        name: 'Avery',
        avatar_color: '#7c3aed',
        user_id: 'user-1',
        created_at: '2026-07-23T12:00:00.000Z',
      }),
    ).toMatchObject({
      avatarColor: '#7c3aed',
      userId: 'user-1',
      createdAt: '2026-07-23T12:00:00.000Z',
    })

    expect(
      mapLabelRow({
        id: 'label-1',
        name: 'Design',
        color: '#0ea5e9',
        user_id: 'user-1',
        created_at: '2026-07-23T12:00:00.000Z',
      }),
    ).toMatchObject({ name: 'Design', userId: 'user-1' })

    expect(
      mapCommentRow({
        id: 'comment-1',
        task_id: 'task-1',
        member_id: null,
        content: 'Ready for review',
        user_id: 'user-1',
        created_at: '2026-07-23T12:00:00.000Z',
      }),
    ).toMatchObject({ taskId: 'task-1', memberId: null, userId: 'user-1' })

    expect(
      mapActivityRow({
        id: 'activity-1',
        task_id: 'task-1',
        action_type: 'status_change',
        details: 'Moved from To Do to In Progress',
        user_id: 'user-1',
        created_at: '2026-07-23T12:00:00.000Z',
      }),
    ).toMatchObject({
      taskId: 'task-1',
      actionType: 'status_change',
      userId: 'user-1',
    })
  })
})

describe('workspace write helpers', () => {
  it('deduplicates relation IDs and supports legacy single assignees', () => {
    expect(uniqueIds(['member-1', '', 'member-1', 'member-2'])).toEqual([
      'member-1',
      'member-2',
    ])
    expect(normalizeAssigneeIds('member-1')).toEqual(['member-1'])
    expect(normalizeAssigneeIds(null)).toEqual([])
  })

  it('maps the UI task payload back to database column names', () => {
    expect(
      toTaskWritePayload({
        title: 'Tune combat',
        description: 'Balance the first encounter',
        status: 'todo',
        priority: 'normal',
        dueDate: '',
        userId: 'user-1',
      }),
    ).toEqual({
      title: 'Tune combat',
      description: 'Balance the first encounter',
      status: 'todo',
      priority: 'normal',
      due_date: null,
      user_id: 'user-1',
    })
  })
})
