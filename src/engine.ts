/** Typed wrapper over the Blood engine. Offsets mirror engine/save.blood. */
export const W = 9
export const CELLS = 81
export const SAVE_WORDS = 410
const EVENT_WORDS = 512

export const FAMILY = {
  flower: 1,
  orb: 2,
  creature: 3,
  stone: 4,
  shroom: 5,
  chest: 6,
  shell: 7,
  harvest: 8,
  pottery: 9,
  waymark: 10,
  crystal: 11,
  honey: 12,
} as const
export const familyOf = (item: number) => item >> 4
export const tierOf = (item: number) => item & 15
/** Chests stop early. */
export const topTier = (item: number) => (familyOf(item) < FAMILY.chest ? 8 : familyOf(item) === FAMILY.chest ? 4 : 6)

const OP = {
  move: 1,
  well: 2,
  basket: 3,
  orb: 4,
  sell: 5,
  deliver: 6,
  skip: 7,
  upgrade: 8,
  calm: 9,
  island: 10,
  sow: 11,
  hint: 12,
  refill: 13,
  day: 14,
  harvest: 15,
  open: 16,
  store: 17,
  unpack: 18,
  reach: 19,
} as const

export type GameEvent =
  | { kind: 'used'; cell: number; into: number; item: number }
  | { kind: 'merged'; cell: number; item: number; group: number }
  | { kind: 'spawned'; cell: number; item: number; source: number }
  | { kind: 'cleared'; cell: number }
  | { kind: 'light'; cell: number; amount: number; orb: boolean }
  | { kind: 'flow'; streak: number; percent: number; depth: number }
  | { kind: 'surge'; charges: number }
  | { kind: 'order'; slot: number; coins: number; xp: number }
  | { kind: 'level'; level: number }
  | { kind: 'found'; item: number; coins: number }
  | { kind: 'island'; island: number; stars: number; taps: number }
  | { kind: 'moved'; from: number; to: number }
  | { kind: 'hint'; from: number; to: number; group: number }
  | { kind: 'diamonds'; amount: number }
  | { kind: 'daily'; streak: number; coins: number; diamonds: number }
  | { kind: 'bramble'; cell: number; left: number }
  | { kind: 'harvest'; cell: number; into: number }
  | { kind: 'goal'; slot: number; coins: number; diamonds: number }
  | { kind: 'festival'; gift: number; coins: number; diamonds: number }
  | { kind: 'gift'; chests: number }
  | { kind: 'opened'; cell: number; tier: number; coins: number }
  | { kind: 'stored'; cell: number; slot: number; item: number }

function decode(k: number, a: number, b: number, c: number): GameEvent {
  switch (k) {
    case 1:
      return { kind: 'used', cell: a, into: b, item: c }
    case 2:
      return { kind: 'merged', cell: a, item: b, group: c }
    case 3:
      return { kind: 'spawned', cell: a, item: b, source: c }
    case 4:
      return { kind: 'cleared', cell: a }
    case 5:
      return { kind: 'light', cell: a, amount: b, orb: c === 1 }
    case 6:
      return { kind: 'flow', streak: a, percent: b, depth: c }
    case 7:
      return { kind: 'surge', charges: a }
    case 8:
      return { kind: 'order', slot: a, coins: b, xp: c }
    case 9:
      return { kind: 'level', level: a }
    case 10:
      return { kind: 'found', item: a, coins: b }
    case 11:
      return { kind: 'island', island: a, stars: b, taps: c }
    case 12:
      return { kind: 'moved', from: a, to: b }
    case 13:
      return { kind: 'hint', from: a, to: b, group: c }
    case 14:
      return { kind: 'diamonds', amount: a }
    case 15:
      return { kind: 'daily', streak: a, coins: b, diamonds: c }
    case 16:
      return { kind: 'bramble', cell: a, left: b }
    case 17:
      return { kind: 'harvest', cell: a, into: b }
    case 18:
      return { kind: 'goal', slot: a, coins: b, diamonds: c }
    case 19:
      return { kind: 'festival', gift: a, coins: b, diamonds: c }
    case 20:
      return { kind: 'gift', chests: a }
    case 21:
      return { kind: 'opened', cell: a, tier: b, coins: c }
    case 22:
      return { kind: 'stored', cell: a, slot: b, item: c }
    default:
      throw new Error(`Unknown engine event ${k}`)
  }
}

interface Exports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc(bytes: number, align: number): number
  dl_new(seed: number): bigint
  dl_load(ptr: number, len: number): bigint
  dl_free(h: bigint): number
  dl_act(h: bigint, op: number, a: number, b: number): number
  dl_tick(h: bigint, ms: number): number
  dl_snapshot(h: bigint, ptr: number, len: number): number
  dl_events(h: bigint, ptr: number, len: number): number
}

export class Engine {
  private e: Exports
  private save: number
  private ev: number

  private constructor(e: Exports) {
    this.e = e
    e.__wasm_call_ctors?.()
    this.save = e.blood_alloc(SAVE_WORDS * 4, 16) >>> 0
    this.ev = e.blood_alloc(EVENT_WORDS * 4, 16) >>> 0
    if (!this.save || !this.ev) throw new Error('Engine is out of memory')
  }

  static async load(bytes: BufferSource): Promise<Engine> {
    const { instance } = await WebAssembly.instantiate(bytes, {})
    return new Engine(instance.exports as unknown as Exports)
  }

  start(seed: number): Game {
    return new Game(this, this.e.dl_new(seed))
  }

  /** Returns null when the save is damaged or from another version. */
  resume(words: Uint32Array): Game | null {
    if (words.length !== SAVE_WORDS) return null
    this.words(this.save, SAVE_WORDS).set(words)
    const h = this.e.dl_load(this.save, SAVE_WORDS)
    return h === 0n ? null : new Game(this, h)
  }

  /** Memory can move when it grows, so never keep one of these. */
  private words(ptr: number, n: number) {
    return new Uint32Array(this.e.memory.buffer, ptr, n)
  }

  act(h: bigint, op: number, a = 0, b = 0) {
    return this.e.dl_act(h, op, a, b) >>> 0
  }
  tick(h: bigint, ms: number) {
    this.e.dl_tick(h, Math.min(0xffffffff, Math.max(0, Math.floor(ms))))
  }
  free(h: bigint) {
    this.e.dl_free(h)
  }
  snapshot(h: bigint) {
    if (!this.e.dl_snapshot(h, this.save, SAVE_WORDS)) throw new Error('Engine lost the game')
    return this.words(this.save, SAVE_WORDS).slice()
  }
  events(h: bigint): GameEvent[] {
    const n = this.e.dl_events(h, this.ev, EVENT_WORDS) >>> 0
    const w = this.words(this.ev, n)
    const out: GameEvent[] = []
    for (let i = 0; i < n; i += 4) out.push(decode(w[i]!, w[i + 1]!, w[i + 2]!, w[i + 3]!))
    return out
  }
}

export class Game {
  private engine: Engine
  private h: bigint
  constructor(engine: Engine, h: bigint) {
    this.engine = engine
    this.h = h
  }

  move(from: number, to: number) {
    return this.engine.act(this.h, OP.move, from, to)
  }
  well() {
    return this.engine.act(this.h, OP.well)
  }
  basket() {
    return this.engine.act(this.h, OP.basket)
  }
  orb(cell: number) {
    return this.engine.act(this.h, OP.orb, cell)
  }
  /** How many foggy tiles this orb would clear now. Changes nothing. */
  orbReach(cell: number) {
    return Math.max(0, this.engine.act(this.h, OP.reach, cell) - 1)
  }
  sell(cell: number) {
    return this.engine.act(this.h, OP.sell, cell)
  }
  deliver(slot: number) {
    return this.engine.act(this.h, OP.deliver, slot)
  }
  skip(slot: number) {
    return this.engine.act(this.h, OP.skip, slot)
  }
  upgrade(kind: number) {
    return this.engine.act(this.h, OP.upgrade, kind)
  }
  calm(on: boolean) {
    return this.engine.act(this.h, OP.calm, on ? 1 : 0)
  }
  nextIsland() {
    return this.engine.act(this.h, OP.island)
  }
  sow(family: number) {
    return this.engine.act(this.h, OP.sow, family)
  }
  hint() {
    return this.engine.act(this.h, OP.hint)
  }
  refill() {
    return this.engine.act(this.h, OP.refill)
  }
  claimDay(day: number) {
    return this.engine.act(this.h, OP.day, day)
  }
  harvest(at: number) {
    return this.engine.act(this.h, OP.harvest, at)
  }
  openChest(at: number) {
    return this.engine.act(this.h, OP.open, at)
  }
  store(at: number) {
    return this.engine.act(this.h, OP.store, at)
  }
  unpack(slot: number, to = CELLS) {
    return this.engine.act(this.h, OP.unpack, slot, to)
  }
  tick(ms: number) {
    this.engine.tick(this.h, ms)
  }
  events() {
    return this.engine.events(this.h)
  }
  view() {
    return new View(this.engine.snapshot(this.h))
  }
  free() {
    this.engine.free(this.h)
  }
}

/** A read-only picture of the game. `words` is also the save file. */
export class View {
  readonly words: Uint32Array
  constructor(words: Uint32Array) {
    this.words = words
  }
  private at(i: number) {
    return this.words[i]!
  }
  get island() {
    return this.at(3)
  }
  get level() {
    return this.at(4)
  }
  get xp() {
    return this.at(5)
  }
  get coins() {
    return this.at(6)
  }
  get charges() {
    return this.at(7)
  }
  get basket() {
    return this.at(9)
  }
  get calm() {
    return this.at(11) === 1
  }
  get streak() {
    return this.at(12)
  }
  get flowLeft() {
    return this.at(13)
  }
  get bestStreak() {
    return this.at(14)
  }
  get skipLeft() {
    return this.at(15)
  }
  get xpNeed() {
    return this.at(30)
  }
  get wellCap() {
    return this.at(31)
  }
  get flowWindow() {
    return this.at(33)
  }
  get percent() {
    return this.at(34)
  }
  get diamonds() {
    return this.at(200)
  }
  get seedFamily() {
    return this.at(201)
  }
  get seedLeft() {
    return this.at(202)
  }
  get hintLeft() {
    return this.at(203)
  }
  get lastDay() {
    return this.at(204)
  }
  get seedCost() {
    return this.at(206)
  }
  get dayStreak() {
    return this.at(205)
  }
  get gifts() {
    return this.at(208)
  }
  get sanctuary() {
    return this.at(209)
  }
  get stars() {
    return this.at(210)
  }
  get taps() {
    return this.at(211)
  }
  get islandStreak() {
    return this.at(212)
  }
  get festivalPoints() {
    return this.at(214)
  }
  get festivalGifts() {
    return this.at(215)
  }
  get lastStars() {
    return this.at(217)
  }
  get starTaps() {
    return this.at(218)
  }
  get festivalNeed() {
    return this.at(219)
  }
  get satchelSlots() {
    return this.at(238)
  }
  get layout() {
    return this.at(239)
  }
  get satchel() {
    return this.words.subarray(220, 226)
  }
  get goalSets() {
    return this.at(235)
  }
  /** Whether the last few tiles are left, when light counts for more. */
  get dawn() {
    return this.at(237) === 1
  }
  /** The family found only on this island, or 0. */
  get native() {
    return this.at(236)
  }
  get goals() {
    return [226, 229, 232].map(i => ({ kind: this.at(i), need: this.at(i + 1), have: this.at(i + 2) }))
  }
  get thorns() {
    return this.words.subarray(240, 240 + CELLS)
  }
  get ripe() {
    return this.words.subarray(321, 321 + CELLS)
  }
  /** Whether an item could be put on this tile. */
  open(cell: number) {
    return !this.items[cell] && !this.fog[cell] && !this.thorns[cell]
  }
  isRipe(cell: number) {
    return this.ripe[cell] === RIPE_MS && !this.fog[cell]
  }
  get orders() {
    return this.words.subarray(17, 20)
  }
  get upgrades() {
    return [this.at(20), this.at(21), this.at(22), this.at(216)]
  }
  get items() {
    return this.words.subarray(38, 38 + CELLS)
  }
  get fog() {
    return this.words.subarray(119, 119 + CELLS)
  }
  found(item: number) {
    const f = familyOf(item)
    const word = f > FAMILY.chest ? 402 + f - FAMILY.shell : 23 + (f % 6)
    return ((this.at(word) >> (tierOf(item) - 1)) & 1) === 1
  }
  get fogTiles() {
    let n = 0
    for (const f of this.fog) if (f) n++
    return n
  }
}

/** Mirrors upgrade_cost in engine/balance.blood. */
const RIPE_MS = 60_000
export const REFILL_DIAMONDS = 15
export const HINT_DIAMONDS = 2
/** Player level at which each family starts to appear. Native families have none. */
export const UNLOCK_LEVEL: readonly number[] = [0, 1, 1, 2, 3, 5]
export const upgradeCost = (owned: number) => (25 * (owned + 1) * (owned + 2) ** 2) / 2
