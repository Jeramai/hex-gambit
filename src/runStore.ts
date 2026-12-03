import type { Run } from './rules/run'
import { parseRunSave, type RunSave } from './rules/runSave'

const KEY = 'hex-gambit.run'

export const loadRun = (): RunSave | undefined => {
  try {
    return parseRunSave(localStorage.getItem(KEY))
  } catch {
    return undefined
  }
}

export const saveRun = (run: Run): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify(run.toSave()))
  } catch {
    // Private mode or blocked storage: the run is not kept across reloads.
  }
}

export const clearRun = (): void => {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was stored.
  }
}
