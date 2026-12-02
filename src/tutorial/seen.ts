const KEY = 'hex-gambit.tutorial-seen'

export const tutorialSeen = (): boolean => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export const markTutorialSeen = (): void => {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // Private mode or blocked storage: the tutorial shows again next time.
  }
}
