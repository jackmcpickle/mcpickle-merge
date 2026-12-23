import {
  CELLS,
  Engine,
  FAMILY,
  REFILL_DIAMONDS,
  SAVE_WORDS,
  UNLOCK_LEVEL,
  W,
  familyOf,
  tierOf,
  upgradeCost,
  type Game,
  type GameEvent,
  type View,
} from './engine.ts'
import { FAMILIES, FAMILY_NAMES, FAMILY_NOTES, TIERS, itemName, itemOf } from './items.ts'
import { Board } from './scene.ts'
import { chime, fanfare, sound } from './sound.ts'

const SAVE_KEY = 'driftlight.save'
const $ = <T extends HTMLElement = HTMLElement>(id: string) => {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing #${id}`)
  return el as T
}

/** The save is the engine's own words plus the wall clock, which the engine never sees. */
interface Saved {
  at: number
  sound: boolean
  words: number[]
}
function readSave(): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Partial<Saved> | null
    return s && typeof s.at === 'number' && Array.isArray(s.words) && s.words.length === SAVE_WORDS
      ? { at: s.at, sound: s.sound !== false, words: s.words }
      : null
  } catch {
    return null
  }
}

async function boot() {
  const response = await fetch(`${import.meta.env.BASE_URL}engine.wasm`)
  if (!response.ok) throw new Error('The game engine is missing. Run "pnpm engine" first.')
  const engine = await Engine.load(await response.arrayBuffer())
  const saved = readSave()
  const resumed = saved && engine.resume(Uint32Array.from(saved.words))
  const game = resumed ?? engine.start(crypto.getRandomValues(new Uint32Array(1))[0]!)
  if (saved && resumed) {
    sound.on = saved.sound
    game.tick(Date.now() - saved.at)
  }
  run(game, !resumed)
}

function run(game: Game, fresh: boolean) {
  const canvas = $<HTMLCanvasElement>('board')
  const board = new Board(canvas)
  let view: View = game.view()
  board.sync(view)
  const everything = FAMILIES.flatMap(f => Array.from({ length: TIERS }, (_, i) => itemOf(f, i + 1)))
  const pictures = board.portraits(everything)
  const picture = (item: number) => `<img src="${pictures.get(item) ?? ''}" alt="" draggable="false">`
  const coins = (n: number) => `<span class="cost"><span class="coin"></span>${n}</span>`
  const gems = (n: number) => `<span class="cost"><span class="gem"></span>${n}</span>`

  // ── Messages ──────────────────────────────────────────────────────────────
  const toast = (text: string, big = false) => {
    const el = document.createElement('div')
    el.className = big ? 'toast big' : 'toast'
    el.textContent = text
    const box = $('toasts')
    box.append(el)
    while (box.children.length > 3) box.firstElementChild?.remove()
    setTimeout(() => el.remove(), big ? 2600 : 1900)
  }
  const announce = (events: readonly GameEvent[]) => {
    let merges = 0
    for (const e of events) {
      if (e.kind === 'flow') {
        chime(e.streak - 1, merges++ * 0.28)
        if (e.depth > 0) toast(e.depth === 1 ? 'Chain merge!' : `Chain of ${e.depth + 1}!`, true)
      } else if (e.kind === 'surge') toast(`Surge! ${e.charges} charges back`, true)
      else if (e.kind === 'level') {
        const family = FAMILIES.find(f => UNLOCK_LEVEL[f as 1] === e.level)
        toast(family ? `Level ${e.level}: ${FAMILY_NAMES[family]} unlocked` : `Level ${e.level}!`, true)
        fanfare()
      } else if (e.kind === 'order') {
        toast(`Order done: +${e.coins} coins`)
        fanfare()
      } else if (e.kind === 'found' && tierOf(e.item) > 1) toast(`New recipe: ${itemName(e.item)}`)
      else if (e.kind === 'spawned') {
        if (e.source === 3) toast('Lucky extra!')
        chime(0, 0, 0.05)
      } else if (e.kind === 'hint') board.showHint(e.from, e.to)
      else if (e.kind === 'island') {
        islandDone(e.island)
        fanfare()
      } else if (e.kind === 'daily') toast(`Day ${e.streak}: +${e.coins} coins, +${e.diamonds} diamonds`, true)
    }
  }
  /** Runs one action and shows what came of it. */
  const act = (action: () => number, refused = '') => {
    const ok = action() > 0
    const events = game.events()
    board.play(events)
    view = game.view()
    board.sync(view)
    announce(events)
    if (!ok && refused) toast(refused)
    select(-1)
    draw()
    save()
    return ok
  }
  const save = () => {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ at: Date.now(), sound: sound.on, words: [...game.view().words] } satisfies Saved),
      )
    } catch {
      /* Private browsing: play on without saving. */
    }
  }

  // ── Dialogs ───────────────────────────────────────────────────────────────
  const dialog = $<HTMLDialogElement>('dialog'),
    body = $('dialog-body')
  const open = (html: string, wire: () => void = () => {}) => {
    body.innerHTML = html
    wire()
    if (!dialog.open) dialog.showModal()
  }
  dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close()
  })
  const each = (selector: string, f: (el: HTMLButtonElement, n: number) => void) =>
    body
      .querySelectorAll<HTMLButtonElement>(selector)
      .forEach(el => el.addEventListener('click', () => f(el, Number(el.dataset.n))))

  const recipes = () =>
    open(
      `<h2>Recipe book</h2><p>Three of a kind make the next one. Five make two.</p>${FAMILIES.map(f => {
        const locked = UNLOCK_LEVEL[f as 1] > view.level
        return `<h3>${FAMILY_NAMES[f]}</h3><p>${locked ? `Unlocks at level ${UNLOCK_LEVEL[f as 1]}.` : FAMILY_NOTES[f]}</p><ul class="recipes">${Array.from(
          { length: TIERS },
          (_, i) => itemOf(f, i + 1),
        )
          .map(item =>
            view.found(item)
              ? `<li>${picture(item)}${itemName(item)}</li>`
              : `<li class="unknown">${picture(item)}Not found</li>`,
          )
          .join('')}</ul>`
      }).join('')}`,
    )

  const seeds = () =>
    open(
      `<h2>Seeds</h2><p>${view.seedLeft ? `${FAMILY_NAMES[view.seedFamily]} are sown for ${view.seedLeft} more taps.` : 'Sow a family and most of your next 10 Wellspring taps will bring it.'}</p>${FAMILIES.map(
        f => {
          const locked = UNLOCK_LEVEL[f as 1] > view.level
          return `<div class="row">${picture(itemOf(f, 2))}<div><b>${FAMILY_NAMES[f]}</b>${locked ? `<p>Unlocks at level ${UNLOCK_LEVEL[f as 1]}</p>` : ''}</div><button class="buy" data-n="${f}" ${locked || view.seedLeft || view.coins < view.seedCost ? 'disabled' : ''}>${coins(view.seedCost)}</button></div>`
        },
      ).join('')}`,
      () =>
        each('.buy', (_, f) => {
          if (act(() => game.sow(f))) {
            toast(`${FAMILY_NAMES[f]} sown`)
            dialog.close()
          }
        }),
    )

  const UPGRADES = [
    ['Deeper well', '5 more charges'],
    ['Quicker spring', 'Charges return faster'],
    ['Rich soil', 'More tier 2 finds'],
  ] as const
  const shop = () =>
    open(
      `<h2>Upgrades</h2>${UPGRADES.map(([name, note], k) => {
        const owned = view.upgrades[k]!
        return `<div class="row"><div><b>${name}</b><p>${note}. Level ${owned} of 8.</p></div><button class="buy" data-n="${k}" ${owned >= 8 || view.coins < upgradeCost(owned) ? 'disabled' : ''}>${owned >= 8 ? 'Max' : coins(upgradeCost(owned))}</button></div>`
      }).join('')}`,
      () =>
        each('.buy', (_, k) => {
          if (act(() => game.upgrade(k))) shop()
        }),
    )

  const diamonds = () =>
    open(
      `<h2>Diamonds</h2><p>Earn them from levels, rare discoveries, daily visits and finished islands.</p>
    <div class="row"><div><b>Refill the Wellspring</b><p>${view.wellCap} charges right away.</p></div><button class="buy" ${view.diamonds < REFILL_DIAMONDS ? 'disabled' : ''}>${gems(REFILL_DIAMONDS)}</button></div>`,
      () =>
        each('.buy', () => {
          if (act(() => game.refill())) dialog.close()
        }),
    )

  const menu = () =>
    open(
      `<h2>Settings</h2>
    <div class="row"><div><b>Calm mode</b><p>Your Flow streak lasts for a few moves instead of a few seconds.</p></div><button class="buy" data-n="0">${view.calm ? 'Turn off' : 'Turn on'}</button></div>
    <div class="row"><div><b>Sound</b></div><button class="buy" data-n="1">${sound.on ? 'Turn off' : 'Turn on'}</button></div>
    <h3>How to play</h3><p>Drag an item next to two matching ones, or drop it on a match. Merges make light, and light clears fog. Items in fog can't move, but they can join a merge. Merge again quickly to build Flow and earn more.</p>`,
      () =>
        each('.buy', (_, n) => {
          if (n === 0) act(() => game.calm(!view.calm))
          else {
            sound.on = !sound.on
            save()
          }
          menu()
        }),
    )

  const islandDone = (n: number) =>
    open(
      `<h2>Island ${n} is clear!</h2><p>You burned off all the fog and earned 10 diamonds. The next island has thicker fog. Your level, coins, upgrades and recipes come with you, and the items stay here.</p><button class="buy">Sail to island ${n + 1}</button>`,
      () =>
        each('.buy', () => {
          dialog.close()
          act(() => game.nextIsland())
        }),
    )

  // ── HUD ───────────────────────────────────────────────────────────────────
  let ordersShown = ''
  const text = (id: string, value: string) => {
    const el = $(id)
    if (el.textContent !== value) el.textContent = value
  }
  const fill = (id: string, part: number) => {
    $(id).style.transform = `scaleX(${Math.max(0, Math.min(1, part))})`
  }
  const draw = () => {
    text('level', `Level ${view.level}`)
    fill('xp', view.xp / view.xpNeed)
    text('coins', view.coins.toLocaleString())
    text('diamonds', view.diamonds.toLocaleString())
    text('charges', `${view.charges}/${view.wellCap}`)
    $<HTMLButtonElement>('well').disabled = view.charges === 0
    text('basket-count', view.basket ? `${view.basket} finds` : 'Empty')
    $<HTMLButtonElement>('basket').disabled = view.basket === 0
    const noHint = view.hintLeft > 0
    text('hint-cost', noHint ? '1 diamond' : 'Free')
    text('seed-note', view.seedLeft ? `${view.seedLeft} left` : `${view.seedCost} coins`)
    text('book-count', `${everything.filter(i => view.found(i)).length}/${everything.length}`)
    text('shop-note', [...view.upgrades].some(u => u < 8 && view.coins >= upgradeCost(u)) ? 'Ready' : '')
    text(
      'fog-left',
      view.fogTiles
        ? `Island ${view.island}: ${view.fogTiles} foggy ${view.fogTiles === 1 ? 'tile' : 'tiles'} left`
        : `Island ${view.island} is clear`,
    )
    const flow = $('flow')
    flow.hidden = view.streak < 1
    if (view.streak) {
      text('flow-text', `Flow ${view.streak}  ×${(view.percent / 100).toFixed(1)}`)
      fill('flow-bar', view.flowLeft / view.flowWindow)
    }
    const ready = [...view.orders].map(o => view.items.some((x, i) => x === o && !view.fog[i]))
    const key = `${view.orders.join()}|${ready.join()}|${view.skipLeft > 0}`
    if (key !== ordersShown) {
      ordersShown = key
      $('orders').innerHTML = [...view.orders]
        .map(
          (o, n) =>
            `<div class="order ${ready[n] ? 'ready' : ''}"><button data-n="${n}" aria-label="${ready[n] ? 'Deliver' : 'Wanted:'} ${itemName(o)}" title="${itemName(o)}">${picture(o)}<small>${ready[n] ? 'Deliver' : itemName(o)}</small></button><button class="skip" data-skip="${n}" aria-label="Swap this order" ${view.skipLeft ? 'disabled' : ''}>↻</button></div>`,
        )
        .join('')
    }
  }
  $('orders').addEventListener('click', e => {
    const b = (e.target as Element).closest('button')
    if (!b) return
    if (b.dataset.skip) act(() => game.skip(Number(b.dataset.skip)))
    else act(() => game.deliver(Number(b.dataset.n)), `You need a ${itemName(view.orders[Number(b.dataset.n)]!)}`)
  })

  const hasRoom = () => view.items.some((x, i) => !x && !view.fog[i])
  const tapWell = () =>
    act(() => game.well(), hasRoom() ? 'The Wellspring is resting' : 'No room. Merge or sell something.')
  $('well').addEventListener('click', tapWell)
  $('basket').addEventListener('click', () => act(() => game.basket(), 'No room. Merge or sell something.'))
  $('hint').addEventListener('click', () => {
    const broke = view.hintLeft > 0 && view.diamonds < 1
    act(
      () => game.hint(),
      broke ? `Next free hint in ${Math.ceil(view.hintLeft / 1000)} s` : 'No merges yet. Tap the Wellspring.',
    )
  })
  $('seeds').addEventListener('click', seeds)
  $('book').addEventListener('click', recipes)
  $('shop').addEventListener('click', shop)
  $('diamonds-button').addEventListener('click', diamonds)
  $('menu').addEventListener('click', menu)

  // ── Selecting and dragging ────────────────────────────────────────────────
  const info = $('info')
  const canLift = (cell: number) => cell >= 0 && view.items[cell]! > 0 && view.fog[cell] === 0
  const select = (cell: number) => {
    info.hidden = cell < 0 || !view.items[cell]
    if (info.hidden) return
    const item = view.items[cell]!,
      at = board.screen(cell)
    const foggy = view.fog[cell]! > 0
    info.innerHTML = `<span>${itemName(item)}${foggy ? ' (in fog)' : ''}</span>${!foggy && familyOf(item) === FAMILY.orb ? '<button data-do="orb">Release light</button>' : ''}${foggy ? '' : `<button data-do="sell">Sell ${3 ** (tierOf(item) - 1)}</button>`}`
    info.querySelector('[data-do=orb]')?.addEventListener('click', () => act(() => game.orb(cell)))
    info.querySelector('[data-do=sell]')?.addEventListener('click', () => act(() => game.sell(cell)))
    const half = info.offsetWidth / 2 + 8
    info.style.left = `${Math.max(half, Math.min(innerWidth - half, at.x))}px`
    info.style.top = `${at.y - 8}px`
  }
  const drop = (from: number, to: number) => {
    if (to < 0 || to === from) {
      board.settle(from)
      return
    }
    if (!game.move(from, to)) {
      board.settle(from)
      toast(view.fog[to] ? 'That tile is still in fog' : 'You need three to merge')
      return
    }
    act(() => 1)
  }
  let held = -1,
    pointer = -1,
    startX = 0,
    startY = 0,
    dragging = false
  canvas.addEventListener('pointerdown', e => {
    if (pointer !== -1 || e.button !== 0) return
    select(-1)
    board.setCursor(-1)
    held = board.pick(e.clientX, e.clientY)
    pointer = e.pointerId
    startX = e.clientX
    startY = e.clientY
    dragging = false
    canvas.setPointerCapture(pointer)
  })
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== pointer || !canLift(held)) return
    dragging ||= Math.hypot(e.clientX - startX, e.clientY - startY) > 8
    if (dragging) {
      board.drag(held, e.clientX, e.clientY)
      board.setCursor(board.pick(e.clientX, e.clientY), true)
    }
  })
  const release = (e: PointerEvent, cancelled: boolean) => {
    if (e.pointerId !== pointer) return
    const from = held
    held = -1
    pointer = -1
    board.setCursor(-1)
    if (from < 0) return
    if (dragging) drop(from, cancelled ? -1 : board.pick(e.clientX, e.clientY))
    else if (!cancelled) select(from)
  }
  canvas.addEventListener('pointerup', e => release(e, false))
  canvas.addEventListener('pointercancel', e => release(e, true))

  // The whole board also works from the keyboard.
  let cursor = 40,
    lifted = -1
  canvas.addEventListener('keydown', e => {
    const x = cursor % W,
      y = Math.floor(cursor / W)
    if (e.key === 'ArrowLeft' && x > 0) cursor--
    else if (e.key === 'ArrowRight' && x < W - 1) cursor++
    else if (e.key === 'ArrowUp' && y > 0) cursor -= W
    else if (e.key === 'ArrowDown' && y < CELLS / W - 1) cursor += W
    else if (e.key === 'Enter' || e.key === ' ') {
      if (lifted >= 0) {
        const from = lifted
        lifted = -1
        drop(from, cursor)
      } else if (canLift(cursor)) {
        lifted = cursor
        select(cursor)
      }
    } else if (e.key === 'Escape') {
      lifted = -1
      select(-1)
    } else if (e.key === 'w' || e.key === 'W') tapWell()
    else return
    e.preventDefault()
    board.setCursor(cursor, lifted >= 0)
  })
  canvas.addEventListener('blur', () => {
    lifted = -1
    board.setCursor(-1)
  })

  // ── Time ──────────────────────────────────────────────────────────────────
  // Wall time, not frame time, so a hidden tab counts as time away.
  let last = Date.now(),
    prev = performance.now(),
    sinceSave = 0
  const loop = (now: number) => {
    const wall = Date.now(),
      ms = Math.max(0, wall - last)
    last = wall
    game.tick(ms)
    view = game.view()
    draw()
    board.frame(Math.min(0.1, (now - prev) / 1000), dragging ? held : lifted)
    prev = now
    sinceSave += ms
    if (sinceSave > 10_000) {
      sinceSave = 0
      save()
    }
    requestAnimationFrame(loop)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save()
  })
  addEventListener('pagehide', save)

  const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
  if (today > view.lastDay) act(() => game.claimDay(today))
  if (view.fogTiles === 0) islandDone(view.island)
  else if (fresh) toast('Drag the lone seed next to the other two', true)
  draw()
  requestAnimationFrame(loop)
  document.documentElement.dataset.ready = 'true'
}

boot().catch((e: unknown) => {
  console.error(e)
  const p = document.createElement('p')
  p.className = 'toast big'
  p.textContent = e instanceof Error ? e.message : 'The game could not start.'
  $('toasts').append(p)
})
