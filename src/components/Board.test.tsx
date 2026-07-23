import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Board } from './Board'

describe('Board empty states', () => {
  it('offers task creation when the workspace is empty', async () => {
    const user = userEvent.setup()
    const onCreateTask = vi.fn()

    render(
      <Board
        tasks={[]}
        onSelectCard={vi.fn()}
        isFiltered={false}
        onClearFilters={vi.fn()}
        onCreateTask={onCreateTask}
        canCreateTask
      />,
    )

    expect(
      screen.getByRole('heading', { name: 'Ready for the next play?' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create your first task' }))
    expect(onCreateTask).toHaveBeenCalledOnce()
  })

  it('offers to clear filters when no tasks match', async () => {
    const user = userEvent.setup()
    const onClearFilters = vi.fn()

    render(
      <Board
        tasks={[]}
        onSelectCard={vi.fn()}
        isFiltered
        onClearFilters={onClearFilters}
        onCreateTask={vi.fn()}
        canCreateTask
      />,
    )

    expect(
      screen.getByRole('heading', { name: 'No tasks match these filters' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }))
    expect(onClearFilters).toHaveBeenCalledOnce()
  })

  it('keeps creation locked while cloud sync is unavailable', () => {
    const onCreateTask = vi.fn()

    render(
      <Board
        tasks={[]}
        onSelectCard={vi.fn()}
        isFiltered={false}
        onClearFilters={vi.fn()}
        onCreateTask={onCreateTask}
        canCreateTask={false}
      />,
    )

    expect(
      screen.getByRole('button', { name: 'Cloud sync unavailable' }),
    ).toBeDisabled()
    expect(onCreateTask).not.toHaveBeenCalled()
  })
})
