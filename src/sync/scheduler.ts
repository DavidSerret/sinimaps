/** Cuando se sincroniza: de una en una, agrupando cambios y reintentando los fallos. */

/** Espera tras un cambio local, para no disparar una peticion por tecla. */
export const QUIET_MS = 2_000
const FIRST_RETRY_MS = 5_000
const MAX_RETRY_MS = 5 * 60_000

export type SchedulerState = { phase: 'syncing' | 'idle' } | { phase: 'failed'; error: unknown }

export interface Scheduler {
  /** Sincroniza ya. */
  now: () => void
  /** Sincroniza cuando pasen `QUIET_MS` sin que se vuelva a llamar. */
  soon: () => void
  stop: () => void
}

export function createScheduler(
  sync: () => Promise<void>,
  onChange: (state: SchedulerState) => void,
): Scheduler {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let again = false
  let stopped = false
  let failures = 0

  const schedule = (delay: number) => {
    clearTimeout(timer)
    timer = setTimeout(() => void run(), delay)
  }

  const run = async () => {
    clearTimeout(timer)
    if (stopped) {
      return
    }
    if (running) {
      again = true
      return
    }

    running = true
    again = false
    onChange({ phase: 'syncing' })
    let state: SchedulerState = { phase: 'idle' }
    try {
      await sync()
      failures = 0
    } catch (error) {
      failures += 1
      state = { phase: 'failed', error }
    }
    running = false

    // `stop` ha podido llegar durante la espera.
    if (isStopped()) {
      return
    }
    onChange(state)
    if (state.phase === 'failed') {
      schedule(Math.min(FIRST_RETRY_MS * 2 ** (failures - 1), MAX_RETRY_MS))
    } else if (again) {
      schedule(QUIET_MS)
    }
  }

  const isStopped = () => stopped

  return {
    now: () => void run(),
    soon: () => {
      if (stopped) {
        return
      }
      if (running) {
        again = true
      } else {
        schedule(QUIET_MS)
      }
    },
    stop: () => {
      stopped = true
      clearTimeout(timer)
    },
  }
}
