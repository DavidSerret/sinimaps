import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type { SchedulerState } from './scheduler'
import { QUIET_MS, createScheduler } from './scheduler'

const sync = vi.fn<() => Promise<void>>()
const phases: string[] = []
const start = () =>
  createScheduler(sync, (state: SchedulerState) => {
    phases.push(state.phase)
  })

beforeEach(() => {
  vi.useFakeTimers()
  sync.mockReset().mockResolvedValue()
  phases.length = 0
})

afterEach(() => {
  vi.useRealTimers()
})

it('agrupa los cambios seguidos en una sola sincronización', async () => {
  const scheduler = start()
  for (let i = 0; i < 5; i++) {
    scheduler.soon()
    await vi.advanceTimersByTimeAsync(QUIET_MS - 1)
  }
  expect(sync).not.toHaveBeenCalled()

  await vi.advanceTimersByTimeAsync(1)
  expect(sync).toHaveBeenCalledOnce()
  expect(phases).toEqual(['syncing', 'idle'])
})

it('nunca hay dos a la vez, y lo pedido mientras tanto se hace después', async () => {
  let finish = () => undefined as void
  sync.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      }),
  )
  const scheduler = start()
  scheduler.now()
  scheduler.now()
  scheduler.soon()
  await vi.advanceTimersByTimeAsync(QUIET_MS * 10)
  expect(sync).toHaveBeenCalledOnce()

  finish()
  await vi.advanceTimersByTimeAsync(QUIET_MS)
  expect(sync).toHaveBeenCalledTimes(2)
})

it('reintenta solo, cada vez más tarde y como mucho cada 5 minutos', async () => {
  sync.mockRejectedValue(new Error('sin servidor'))
  start().now()
  await vi.advanceTimersByTimeAsync(0)

  for (const seconds of [5, 10, 20, 40, 80, 160, 300, 300]) {
    const before = sync.mock.calls.length
    await vi.advanceTimersByTimeAsync(seconds * 1000 - 1)
    expect(sync).toHaveBeenCalledTimes(before)
    await vi.advanceTimersByTimeAsync(1)
    expect(sync).toHaveBeenCalledTimes(before + 1)
  }

  sync.mockResolvedValue()
  await vi.advanceTimersByTimeAsync(300_000)
  expect(phases.at(-1)).toBe('idle')
  const calls = sync.mock.calls.length
  await vi.advanceTimersByTimeAsync(3_600_000)
  expect(sync).toHaveBeenCalledTimes(calls)
})

it('al parar no queda nada programado', async () => {
  sync.mockRejectedValue(new Error('sin servidor'))
  const scheduler = start()
  scheduler.now()
  await vi.advanceTimersByTimeAsync(0)
  scheduler.stop()
  scheduler.soon()
  scheduler.now()
  await vi.advanceTimersByTimeAsync(3_600_000)
  expect(sync).toHaveBeenCalledOnce()
})
