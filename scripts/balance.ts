/** Plays many games with simulated players and prints how the numbers feel. */
import { readFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Engine, FAMILY, W, CELLS, familyOf, tierOf, type Game, type View } from '../src/engine.ts'

interface Style {
  name: string
  ms: number
  patience: number
  calm: boolean
}
const STYLES: Style[] = [
  { name: 'casual', ms: 3000, patience: 0, calm: false },
  { name: 'casual calm', ms: 3000, patience: 0, calm: true },
  { name: 'planner', ms: 2500, patience: 0.8, calm: false },
  { name: 'planner calm', ms: 2500, patience: 0.8, calm: true },
  { name: 'speedy', ms: 1000, patience: 0, calm: false },
]
const GAMES = Number(process.argv[2] ?? 24)
const LIMIT_MS = 12 * 3600_000
const SESSION_MS = 15 * 60_000
const AWAY_MS = 4 * 3600_000

const near = (i: number) => {
  const x = i % W
  return [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W].filter(j => j >= 0 && j < CELLS)
}

/** One decision, made from the visible board only. Returns false when there is nothing to do. */
function decide(g: Game, v: View, style: Style, rnd: () => number): boolean {
  const { items, fog } = v
  for (let s = 0; s < 3; s++) if (g.deliver(s)) return true
  for (let k = 0; k < 3; k++) if (rnd() < 0.3 && g.upgrade(k)) return true
  if (v.coins >= v.seedCost * 3 && !v.seedLeft && rnd() < 0.2 && g.sow(familyOf(v.orders[0]!))) return true
  const empty = [...items.keys()].filter(i => !items[i] && !fog[i])
  const wanted = new Set(v.orders)

  // Touching groups, then the loose items that could join them.
  const seen = new Set<number>()
  let best: { from: number; to: number; n: number; score: number } | null = null
  for (let i = 0; i < CELLS; i++) {
    const item = items[i]!
    if (!item || seen.has(i) || tierOf(item) >= 8) continue
    const group = [i]
    seen.add(i)
    for (const c of group)
      for (const j of near(c))
        if (items[j] === item && !seen.has(j)) {
          seen.add(j)
          group.push(j)
        }
    const alone = [...items.keys()].filter(
      j => items[j] === item && !fog[j] && !group.includes(j) && !near(j).some(k => items[k] === item),
    )
    const spots = empty.filter(e => near(e).some(j => group.includes(j)))
    const free = [...items.keys()].filter(j => items[j] === item && !fog[j] && !group.includes(j))
    if (!spots.length || !free.length || (group.length < 2 && !alone.length)) continue
    const n = group.length + 1
    const total = group.length + free.length
    if (total < 3) continue
    const score =
      (n >= 3 ? 10 : 0) + n + tierOf(item) + group.filter(c => fog[c]).length * 3 - (wanted.has(item) ? 4 : 0)
    if (!best || score > best.score)
      best = { from: alone[0] ?? free[0]!, to: spots[0]!, n: total >= 5 && n < 5 ? Math.min(n, 2) : n, score }
  }
  const full = empty.length < 6
  if (best) {
    const holdFor5 = best.n >= 3 && best.n < 5 && !full && v.charges > 0 && rnd() < style.patience
    if (!holdFor5 && g.move(best.from, best.to)) return true
  }
  // Loose touching groups of 3+ made by spawns: nudge one member to trigger the merge.
  for (const e of empty)
    for (const j of near(e)) {
      const item = items[j]!
      if (!item || tierOf(item) >= 8 || fog[j]) continue
      const others = near(e).filter(k => k !== j && items[k] === item)
      if (others.length >= 2 && g.move(j, e)) return true
    }
  const orbs = [...items.keys()].filter(i => familyOf(items[i]!) === FAMILY.orb && !fog[i])
  const ripe = orbs.find(i => tierOf(items[i]!) >= (full ? 2 : 4))
  if (ripe !== undefined && g.orb(ripe)) return true
  if (g.basket()) return true
  if (g.well()) return true
  if (best && g.move(best.from, best.to)) return true
  if (!empty.length) {
    const loose = [...items.keys()]
      .filter(i => items[i] && !fog[i])
      .toSorted((a, b) => tierOf(items[a]!) - tierOf(items[b]!))
    if (loose[0] !== undefined && g.sell(loose[0])) return true
  }
  if (g.skip(Math.floor(rnd() * 3))) return true
  return false
}

const loadEngine = () => Engine.load(readFileSync(new URL('../public/engine.wasm', import.meta.url)))

function play(engine: Engine, seed: number, style: Style) {
  let s = seed * 7919 + 1
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647
  const g = engine.start(seed)
  if (style.calm) g.calm(true)
  const r = {
    first: 0,
    level2: 0,
    half: 0,
    done: 0,
    level: 0,
    streak: 0,
    best: 0,
    full: 0,
    idle: 0,
    actions: 0,
    merges: 0,
    big: 0,
    diamonds: 0,
    earned: 0,
    sessions: 1,
  }
  let active = 0,
    session = 0
  while (active < LIMIT_MS) {
    const v = g.view()
    const acted = decide(g, v, style, rnd)
    for (const e of g.events()) {
      if (e.kind === 'merged') {
        r.merges++
        if (e.group >= 5) r.big++
        r.first ||= active + style.ms
      }
      if (e.kind === 'diamonds') r.diamonds += e.amount
      if (e.kind === 'order' || e.kind === 'found') r.earned += e.coins
      if (e.kind === 'flow') r.streak += e.streak
      if (e.kind === 'level' && e.level === 2) r.level2 = active
    }
    r.actions++
    if (!acted) r.idle++
    if (![...v.items.keys()].some(i => !v.items[i] && !v.fog[i])) r.full++
    if (!r.half && v.fogTiles <= 28) r.half = active
    if (v.fogTiles === 0) {
      r.done = active
      break
    }
    g.tick(style.ms)
    active += style.ms
    session += style.ms
    if (session >= SESSION_MS) {
      session = 0
      r.sessions++
      g.tick(AWAY_MS)
    }
  }
  const v = g.view()
  r.level = v.level
  r.best = v.bestStreak
  g.free()
  return r
}

if (!isMainThread) {
  const engine = await loadEngine()
  parentPort!.postMessage(Array.from({ length: GAMES }, (_, i) => play(engine, i + 1, workerData as Style)))
} else {
  await report()
}

async function report() {
  const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[xs.length >> 1]!
  const rows: Record<string, Record<string, string | number>> = {}
  const done: Record<string, number> = {}
  let ok = true
  const target = (name: string, pass: boolean) => {
    console.log(`${pass ? 'pass' : 'MISS'}  ${name}`)
    ok &&= pass
  }
  const all: Record<string, ReturnType<typeof play>[]> = {}
  const results = await Promise.all(
    STYLES.map(
      style =>
        new Promise<ReturnType<typeof play>[]>((resolve, reject) => {
          new Worker(new URL(import.meta.url), { workerData: style, argv: [String(GAMES)] })
            .once('message', resolve)
            .once('error', reject)
        }),
    ),
  )
  for (const [i, style] of STYLES.entries()) {
    const rs = results[i]!
    all[style.name] = rs
    const m = (f: (r: (typeof rs)[number]) => number) => median(rs.map(f))
    done[style.name] = m(r => r.done || LIMIT_MS)
    rows[style.name] = {
      'first merge s': m(r => r.first) / 1000,
      'level 2 min': +(m(r => r.level2) / 60000).toFixed(1),
      'half fog h': +(m(r => r.half) / 3.6e6).toFixed(2),
      'island h': +(done[style.name]! / 3.6e6).toFixed(2),
      finished: `${rs.filter(r => r.done).length}/${GAMES}`,
      sessions: m(r => r.sessions),
      level: m(r => r.level),
      'avg streak': +m(r => r.streak / r.merges).toFixed(1),
      'best streak': m(r => r.best),
      '5+ merges %': Math.round(m(r => r.big / r.merges) * 100),
      'full %': Math.round(m(r => r.full / r.actions) * 100),
      'coins/h': Math.round(m(r => r.earned / ((r.done || LIMIT_MS) / 3.6e6))),
      diamonds: m(r => r.diamonds),
      'nothing to do %': Math.round(m(r => r.idle / r.actions) * 100),
    }
  }
  console.table(rows)
  const times = Object.values(done)
  target(
    'first merge under 10 s for players who want it',
    STYLES.filter(s => !s.patience).every(s => all[s.name]!.every(r => r.first > 0 && r.first <= 10_000)),
  )
  target(
    'level 2 under 3 min',
    Object.values(all).every(rs => median(rs.map(r => r.level2 || Infinity)) < 180_000),
  )
  target(
    'first island takes 1 to 4 active hours',
    times.every(t => t >= 3.6e6 && t <= 4 * 3.6e6),
  )
  target('fastest style at most 2x the slowest', Math.max(...times) <= 2 * Math.min(...times))
  target(
    'calm costs at most 25%',
    done['casual calm']! <= 1.25 * done.casual! && done['planner calm']! <= 1.25 * done.planner!,
  )
  target(
    'board full under 10% of actions',
    Object.values(rows).every(r => Number(r['full %']) < 10),
  )
  if (!ok) process.exitCode = 1
}
