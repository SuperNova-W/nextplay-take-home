import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { WorkspaceStorage } from './StorageContext'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
  window.localStorage.clear()
})

describe('StorageProvider cloud-required mode', () => {
  it('blocks workspace changes when Supabase credentials are absent', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')

    const { StorageProvider, useWorkspace } = await import('./StorageContext')
    let workspace: WorkspaceStorage | null = null

    function Harness() {
      workspace = useWorkspace()
      return <div>{workspace.loading ? 'loading' : 'ready'}</div>
    }

    render(
      <StorageProvider>
        <Harness />
      </StorageProvider>,
    )

    await screen.findByText('ready')
    expect(workspace).not.toBeNull()
    expect(workspace!.availability).toBe('cloud-unavailable')
    expect(workspace!.isOfflineSandbox).toBe(false)

    await expect(
      act(async () => {
        await workspace!.addTask(
        '  Validate controller feel  ',
        'Run another tuning pass.',
        'high',
        '2026-07-30',
        ['m-1', 'm-2'],
        ['l-2'],
      )
      }),
    ).rejects.toThrow('Cloud workspace is unavailable')
    expect(window.localStorage.getItem('np_workspace_snapshot')).toBeNull()
  })
})
