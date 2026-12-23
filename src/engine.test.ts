import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { Engine, FAMILY, REFILL_DIAMONDS, UNLOCK_LEVEL, upgradeCost } from './engine.ts'

let engine: Engine
beforeAll(async () => {
  engine = await Engine.load(readFileSync(new URL('../public/engine.wasm', import.meta.url)))
})
/** A new game with some save words changed. */
function edited(changes: Record<number, number>) {
  const fresh = engine.start(5)
  const { words } = fresh.view()
  fresh.free()
  for (const [i, v] of Object.entries(changes)) words[Number(i)] = v
  const game = engine.resume(words)
  if (!game) throw new Error('Save refused')
  return game
}

describe('engine wrapper', () => {
  it('reports the first merge as events', () => {
    const game = engine.start(1)
    expect(game.move(51, 41)).toBe(2)
    const events = game.events()
    expect(events).toContainEqual({ kind: 'merged', cell: 41, item: 18, group: 3 })
    expect(events.filter(e => e.kind === 'used')).toHaveLength(2)
    expect(game.events()).toEqual([])
  })

  it('plays the same game from the same seed', () => {
    const [a, b] = [engine.start(9), engine.start(9)]
    for (let i = 0; i < 20; i++) {
      a.well()
      b.well()
    }
    expect(a.view().words).toEqual(b.view().words)
  })

  it('refuses damaged saves', () => {
    const { words } = engine.start(1).view()
    expect(engine.resume(words.slice(1))).toBeNull()
    words[38] = 9
    expect(engine.resume(words)).toBeNull()
  })
})

describe('prices the UI shows match what the engine charges', () => {
  it.each([0, 3, 7])('upgrade number %i', owned => {
    const game = edited({ 6: upgradeCost(owned), 20: owned })
    expect(game.upgrade(0)).toBe(1)
    expect(game.view().coins).toBe(0)
  })
  it('refill', () => {
    const game = edited({ 200: REFILL_DIAMONDS })
    expect(game.refill()).toBe(1)
    expect(game.view().diamonds).toBe(0)
  })
  it.each(Object.values(FAMILY).filter(f => f < FAMILY.chest))('family %i unlocks on time', family => {
    const level = UNLOCK_LEVEL[family] ?? 1
    expect(edited({ 4: level, 6: 9999 }).sow(family)).toBe(1)
    if (level > 1) expect(edited({ 4: level - 1, 6: 9999 }).sow(family)).toBe(0)
  })
})
