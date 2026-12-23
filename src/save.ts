import { SAVE_WORDS, type View } from './engine.ts'

const KEY = 'driftlight.save'

/** The engine's own words, plus what it never sees: the wall clock and preferences. */
export interface Saved {
  at: number
  sound: boolean
  coach: number
  words: number[]
}

export function readSave(): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
    if (!s || typeof s.at !== 'number' || !Array.isArray(s.words)) return null
    // Older saves are shorter. The engine fills in what they lack.
    const words = Array.from({ length: SAVE_WORDS }, (_, i) => s.words?.[i] ?? 0)
    return { at: s.at, sound: s.sound !== false, coach: s.coach ?? 99, words }
  } catch {
    return null
  }
}

export function writeSave(view: View, sound: boolean, coach: number) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), sound, coach, words: [...view.words] } satisfies Saved))
  } catch {
    // Private browsing: play on without saving.
  }
}
export function clearSave() {
  localStorage.removeItem(KEY)
}
