/** Plays many games with simulated players and prints how the numbers feel. */
import { readFileSync } from 'node:fs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { Engine, FAMILY, W, CELLS, familyOf, tierOf, topTier, type Game, type View } from '../src/engine.ts'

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
const GAMES = Number(process.argv[2] ?? 12)
const ISLANDS = 8
const LIMIT_MS = 20 * 3600_000
const SESSION_MS = 15 * 60_000
const FIRST_DAY = 20_000
const AWAY_MS = 4 * 3600_000

const near = (i: number) => {
  const x = i % W
  return [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W].filter(j => j >= 0 && j < CELLS)
}

/** One decision, made from the visible board only. Returns false when there is nothing to do. */
function decide(g: Game, v: View, style: Style, rnd: () => number): boolean {
  const { items, fog } = v
  for (let s = 0; s < 3; s++) if (g.deliver(s)) return true
  for (let k = 0; k < 4; k++) if (rnd() < 0.3 && g.upgrade(k)) return true
  if (
    v.coins >= v.seedCost * 3 &&
    !v.seedLeft &&
    rnd() < 0.2 &&
    familyOf(v.orders[0]!) < FAMILY.chest &&
    g.sow(familyOf(v.orders[0]!))
  )
    return true
  const empty = [...items.keys()].filter(i => v.open(i))
  const wanted = new Set(v.orders)

  // Touching groups, then the loose items that could join them.
  const seen = new Set<number>()
  let best: { from: number; to: number; n: number; score: number } | null = null
  for (let i = 0; i < CELLS; i++) {
    const item = items[i]!
    if (!item || seen.has(i) || tierOf(item) >= topTier(item)) continue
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
      if (!item || tierOf(item) >= topTier(item) || fog[j]) continue
      const others = near(e).filter(k => k !== j && items[k] === item)
      if (others.length >= 2 && g.move(j, e)) return true
    }
  for (let i = 0; i < CELLS; i++) {
    if (v.isRipe(i) && g.harvest(i)) return true
    if (familyOf(items[i]!) === FAMILY.chest && !fog[i] && empty.length > 6 && g.openChest(i)) return true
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

/** What a player would notice as a treat. */
const TREATS = new Set(['order', 'level', 'found', 'surge', 'goal', 'festival', 'opened', 'island', 'daily', 'bramble'])

function play(engine: Engine, seed: number, style: Style) {
  let s = seed * 7919 + 1
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647
  const g = engine.start(seed)
  if (style.calm) g.calm(true)
  // A real day number, so weekly festivals run as they do for players.
  let day = FIRST_DAY
  g.claimDay(day)
  const r = {
    first: 0,
    level2: 0,
    streak: 0,
    full: 0,
    idle: 0,
    actions: 0,
    merges: 0,
    big: 0,
    chains: 0,
    diamonds: 0,
    income: {} as Record<string, number>,
    earned: 0,
    minutes: [] as number[],
    stars: [] as number[],
    taps: [] as number[],
    levels: [] as number[],
    finds: [] as number[],
    found: 0,
    gaps: [] as number[],
  }
  let active = 0,
    session = 0,
    clock = 0,
    islandStart = 0,
    lastTreat = 0
  while (active < LIMIT_MS && r.minutes.length < ISLANDS) {
    const v = g.view()
    if (v.fogTiles === 0) {
      r.minutes.push((active - islandStart) / 60_000)
      r.stars.push(v.lastStars)
      r.taps.push(v.taps)
      r.levels.push(v.level)
      r.finds.push(r.found)
      r.found = 0
      islandStart = active
      g.nextIsland()
      continue
    }
    const acted = decide(g, v, style, rnd)
    let treat = false
    for (const e of g.events()) {
      treat ||= TREATS.has(e.kind)
      if (e.kind === 'merged') {
        r.merges++
        if (e.group >= 5) r.big++
        r.first ||= active + style.ms
      }
      if (e.kind === 'found') r.found++
      if (e.kind === 'diamonds') r.diamonds += e.amount
      if ('coins' in e) {
        r.earned += e.coins
        r.income[e.kind] = (r.income[e.kind] ?? 0) + e.coins
      }
      if (e.kind === 'flow') {
        r.streak += e.streak
        if (e.depth) r.chains++
      }
      if (e.kind === 'level' && e.level === 2) r.level2 = active
    }
    if (treat) {
      r.gaps.push((active - lastTreat) / 1000)
      lastTreat = active
    }
    r.actions++
    if (!acted) r.idle++
    if (![...v.items.keys()].some(i => v.open(i))) r.full++
    g.tick(style.ms)
    active += style.ms
    session += style.ms
    clock += style.ms
    if (session >= SESSION_MS) {
      session = 0
      clock += AWAY_MS
      g.tick(AWAY_MS)
      const today = FIRST_DAY + Math.floor(clock / 86_400_000)
      if (today > day) {
        day = today
        g.claimDay(day)
      }
    }
  }
  g.free()
  return { ...r, hours: active / 3.6e6 }
}

const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[xs.length >> 1] ?? Infinity
const share = (xs: number[], p: number) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length * p)] ?? Infinity

if (!isMainThread) {
  const engine = await loadEngine()
  parentPort!.postMessage(Array.from({ length: GAMES }, (_, i) => play(engine, i + 1, workerData as Style)))
} else {
  await report()
}

async function report() {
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
  const islands: Record<string, Record<string, string>> = {}
  const feel: Record<string, Record<string, string | number>> = {}
  const by = new Map(STYLES.map((s, i) => [s.name, results[i]!]))
  const minutes = (name: string, n: number) => median(by.get(name)!.map(r => r.minutes[n] ?? Infinity))
  for (const [name, rs] of by) {
    const m = (f: (r: (typeof rs)[number]) => number) => median(rs.map(f))
    islands[name] = Object.fromEntries(
      Array.from({ length: ISLANDS }, (_, n) => [
        `isle ${n + 1}`,
        `${minutes(name, n).toFixed(0)}m ${m(r => r.taps[n] ?? Infinity)}t L${m(r => r.levels[n] ?? 0)} ${m(r => r.stars[n] ?? 0)}* +${m(r => r.finds[n] ?? 0)}`,
      ]),
    )
    feel[name] = {
      'first merge s': m(r => r.first) / 1000,
      'level 2 min': +(m(r => r.level2) / 60_000).toFixed(1),
      hours: +m(r => r.hours).toFixed(1),
      'avg streak': +m(r => r.streak / r.merges).toFixed(1),
      'chains %': Math.round(m(r => r.chains / r.merges) * 100),
      '5+ %': Math.round(m(r => r.big / r.merges) * 100),
      'treat gap s': m(r => median(r.gaps)),
      'gap p95 s': m(r => share(r.gaps, 0.95)),
      'full %': Math.round(m(r => r.full / r.actions) * 100),
      'idle %': Math.round(m(r => r.idle / r.actions) * 100),
      'coins/h': Math.round(m(r => r.earned / r.hours)),
      'diamonds/h': +m(r => r.diamonds / r.hours).toFixed(1),
    }
  }
  console.table(islands)
  console.table(feel)
  const casual = by.get('casual')!
  console.log(
    'casual coins by source:',
    ['order', 'goal', 'opened', 'festival', 'daily', 'level', 'found', 'bramble', 'sold']
      .map(k => `${k} ${median(casual.map(r => r.income[k] ?? 0))}`)
      .join(', '),
  )
  let ok = true
  const target = (name: string, pass: boolean) => {
    console.log(`${pass ? 'pass' : 'MISS'}  ${name}`)
    ok &&= pass
  }
  const every = (f: (name: string) => boolean) => STYLES.every(s => f(s.name))
  target(
    'first merge under 10 s for players who want it',
    STYLES.filter(s => !s.patience).every(s => by.get(s.name)!.every(r => r.first > 0 && r.first <= 10_000)),
  )
  target(
    'level 2 under 3 min',
    every(n => Number(feel[n]!['level 2 min']) < 3),
  )
  target(
    'first island takes 3 to 20 min',
    every(n => minutes(n, 0) >= 3 && minutes(n, 0) <= 20),
  )
  target(
    'no island in the first eight takes over 60 min',
    every(n => by.get(n)![0]!.minutes.every((_, i) => minutes(n, i) <= 60)),
  )
  target(
    'at least five new recipes on each of the first seven islands',
    every(n => [0, 1, 2, 3, 4, 5, 6].every(i => median(by.get(n)!.map(r => r.finds[i] ?? 0)) >= 5)),
  )
  target(
    'every game finishes eight islands',
    [...by.values()].flat().every(r => r.minutes.length === ISLANDS),
  )
  target(
    'something good at least every 20 s, and every 90 s at worst',
    every(n => Number(feel[n]!['treat gap s']) <= 20 && Number(feel[n]!['gap p95 s']) <= 90),
  )
  target(
    'calm costs at most 25%',
    by.size > 0 &&
      ['casual', 'planner'].every(
        n => median(by.get(`${n} calm`)!.map(r => r.hours)) <= 1.25 * median(by.get(n)!.map(r => r.hours)),
      ),
  )
  target(
    'board full under 10% of actions',
    every(n => Number(feel[n]!['full %']) < 10),
  )
  target(
    'nothing to do under 15% of actions, except at top speed',
    STYLES.filter(s => s.ms > 1000).every(s => Number(feel[s.name]!['idle %']) < 15),
  )
  if (!ok) process.exitCode = 1
}
