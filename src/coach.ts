import type { GameEvent, View } from './engine.ts'

/** Teaches one idea at a time. A step ends when the player has done the thing. */
export const COACH: readonly { text: string; done: (e: GameEvent, v: View) => boolean }[] = [
  { text: 'Drag the lone seed until the ring sits beside the other two.', done: e => e.kind === 'merged' },
  { text: 'Hold the Wellspring to draw new items.', done: (e, v) => e.kind === 'spawned' && v.charges <= 35 },
  { text: 'Merge twice in a row before the Flow bar runs out.', done: e => e.kind === 'flow' && e.streak >= 2 },
  { text: 'Merges make light, and light burns off fog. Clear a foggy tile.', done: e => e.kind === 'cleared' },
  {
    text: 'Orbs hold light. Tap a Spark twice to release it, or merge it into something brighter.',
    done: e => e.kind === 'light' && e.orb,
  },
  { text: 'An order card turns gold when you have the item. Deliver one.', done: e => e.kind === 'order' },
  { text: 'Three make one, but five make two. Try a merge of five.', done: e => e.kind === 'merged' && e.group >= 5 },
]
