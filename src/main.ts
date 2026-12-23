import {
  CELLS,
  Engine,
  FAMILY,
  HINT_DIAMONDS,
  REFILL_DIAMONDS,
  UNLOCK_LEVEL,
  W,
  familyOf,
  tierOf,
  upgradeCost,
  type Game,
  type GameEvent,
  type View,
} from './engine.ts'
import '@fontsource-variable/baloo-2'
import { COACH } from './coach.ts'
import {
  FAMILIES,
  FAMILY_NAMES,
  FAMILY_NOTES,
  goalText,
  homeOf,
  islandName,
  itemName,
  itemOf,
  plural,
  tiersOf,
} from './items.ts'
import { placeIcons } from './icons.ts'
import { clearSave, readSave, writeSave } from './save.ts'
import { Board } from './scene.ts'
import { chime, fanfare, sound } from './sound.ts'

const $ = (id: string) => {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing #${id}`)
  return el
}
const button = (id: string) => $(id) as HTMLButtonElement
const DRAWN = FAMILIES.filter(f => f < FAMILY.chest)
const CALM_UI = matchMedia('(prefers-reduced-motion: reduce)').matches
const localDay = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)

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
  run(game, resumed ? (saved?.coach ?? 99) : 0)
}

function run(game: Game, firstStep: number) {
  const canvas = $('board') as HTMLCanvasElement
  const board = new Board(canvas)
  let view: View = game.view()
  let coach = firstStep
  let erased = false
  board.sync(view)
  placeIcons()
  const everything = FAMILIES.flatMap(tiersOf)
  const pictures = board.portraits(everything)
  const picture = (item: number) => `<img src="${pictures.get(item) ?? ''}" alt="" draggable="false">`
  const coins = (n: number) => `<span class="cost"><span class="coin"></span>${n.toLocaleString()}</span>`
  const gems = (n: number) => `<span class="cost"><span class="gem"></span>${n}</span>`

  // ── Messages ──────────────────────────────────────────────────────────────
  const toast = (text: string, big = false) => {
    const box = $('toasts')
    // The same news twice replaces the old message instead of stacking up.
    for (const old of box.children) if (old.textContent === text) old.remove()
    const el = document.createElement('div')
    el.className = big ? 'toast big' : 'toast'
    el.textContent = text
    box.append(el)
    while (box.children.length > 2) box.firstElementChild?.remove()
    setTimeout(() => el.remove(), big ? 2600 : 1900)
  }
  /** Small numbers that rise from the tile where something happened. */
  const float = (cell: number, words: string, delay = 0, heat = 0) => {
    const el = document.createElement('div')
    const at = board.screen(cell)
    el.className = 'float'
    el.textContent = words
    el.style.left = `${Math.max(52, Math.min(innerWidth - 52, at.x))}px`
    el.style.top = `${at.y}px`
    el.style.fontSize = `${15 + Math.min(10, heat) * 1.3}px`
    el.style.animationDelay = `${delay}s`
    const box = $('floats')
    box.append(el)
    while (box.children.length > 12) box.firstElementChild?.remove()
    setTimeout(() => el.remove(), 1100 + delay * 1000)
  }
  const announce = (events: readonly GameEvent[]) => {
    let merges = 0
    const heat = view.streak
    for (const e of events) {
      if (e.kind === 'flow') {
        chime(e.streak - 1, merges++ * 0.28)
        if (e.depth > 0) toast(e.depth === 1 ? 'Chain merge!' : `Chain of ${e.depth + 1}!`, true)
      } else if (e.kind === 'surge') toast(`Surge! ${e.charges} charges back`, true)
      else if (e.kind === 'level') {
        const family = e.level > 1 && DRAWN.find(f => UNLOCK_LEVEL[f] === e.level)
        toast(
          family ? `Level ${e.level}: ${FAMILY_NAMES[family]} unlocked` : `Level ${e.level}! Wellspring refilled`,
          true,
        )
        fanfare()
      } else if (e.kind === 'order') {
        toast(`Order done: +${e.coins} coins`)
        fanfare()
      } else if (e.kind === 'found' && tierOf(e.item) > 1) toast(`New recipe: ${itemName(e.item)}`)
      else if (e.kind === 'spawned') {
        if (e.source === 3) float(e.cell, 'Lucky!', merges * 0.28, 4)
        chime(0, 0, 0.05)
      } else if (e.kind === 'light') {
        float(e.cell, `+${e.amount.toLocaleString()} light`, 0.2 + merges * 0.28, e.orb ? 8 : heat)
      } else if (e.kind === 'hint') board.showHint(e.from, e.to)
      else if (e.kind === 'goal') {
        toast(`Goal done: +${e.coins} coins${e.diamonds ? `, +${e.diamonds} diamond` : ''}`, true)
        fanfare()
      } else if (e.kind === 'festival') toast(`Festival gift ${e.gift} of 8!`, true)
      else if (e.kind === 'opened') float(e.cell, `+${e.coins} coins`, 0, 6)
      else if (e.kind === 'island') {
        finale(e.stars, e.taps)
      } else if (e.kind === 'daily') toast(`Day ${e.streak}: +${e.coins} coins, +${e.diamonds} diamonds`, true)
      if (COACH[coach]?.done(e, view)) {
        coach++
        if (coach === COACH.length) toast('You know the ropes. Clear the island!', true)
      }
    }
  }
  /** Shows what the engine just did. */
  const settle = () => {
    const events = game.events()
    const wasDawn = view.dawn
    board.play(events)
    view = game.view()
    board.sync(view)
    announce(events)
    if (view.dawn && !wasDawn) {
      toast('Dawn is breaking! Light counts triple', true)
      fanfare()
    }
    select(-1)
    draw()
    save()
  }
  const act = (action: () => number, refused = '') => {
    const ok = action() > 0
    settle()
    if (!ok && refused) toast(refused)
    return ok
  }
  const save = () => {
    if (!erased) writeSave(game.view(), sound.on, coach)
  }

  // ── Dialogs ───────────────────────────────────────────────────────────────
  const dialog = $('dialog') as HTMLDialogElement
  const body = $('dialog-body')
  const open = (html: string, wire?: () => void) => {
    body.innerHTML = html
    wire?.()
    if (!dialog.open) dialog.showModal()
  }
  dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close()
  })
  const onBuy = (f: (n: number) => void) => {
    for (const el of body.querySelectorAll<HTMLButtonElement>('.buy'))
      el.addEventListener('click', () => f(Number(el.dataset.n)))
  }
  const row = (title: string, note: string, action = '', art = '') =>
    `<div class="row">${art}<div><b>${title}</b>${note ? `<p>${note}</p>` : ''}</div>${action}</div>`
  const buy = (n: number, label: string, enabled = true, tone = '') =>
    `<button class="buy ${tone}" data-n="${n}" ${enabled ? '' : 'disabled'}>${label}</button>`
  const meter = (have: number, need: number) =>
    `<div class="meter"><i style="width:${Math.min(100, (have / need) * 100)}%"></i></div>`
  const locked = (f: number) => (UNLOCK_LEVEL[f] ?? 1) > view.level
  const noteOn = (f: number) => {
    const home = homeOf(f)
    if (home) return `Found on ${islandName(home)}. ${view.island >= home ? FAMILY_NOTES[f] : ''}`
    return locked(f) ? `Unlocks at level ${UNLOCK_LEVEL[f]}.` : FAMILY_NOTES[f]
  }

  const recipes = () =>
    open(
      `<h2>Recipe book</h2><p>Three of a kind make the next one. Five make two.</p>${FAMILIES.map(f => {
        const cells = tiersOf(f).map(item =>
          view.found(item)
            ? `<li>${picture(item)}${itemName(item)}</li>`
            : `<li class="unknown">${picture(item)}Not found</li>`,
        )
        return `<h3>${FAMILY_NAMES[f]}</h3><p>${noteOn(f)}</p><ul class="recipes">${cells.join('')}</ul>`
      }).join('')}`,
    )

  const seeds = () =>
    open(
      `<h2>Seeds</h2><p>${view.seedLeft ? `${FAMILY_NAMES[view.seedFamily]} are sown for ${view.seedLeft} more draws.` : 'Sow a family and most of your next 10 Wellspring draws will bring it.'}</p>${DRAWN.map(
        f =>
          row(
            FAMILY_NAMES[f] ?? '',
            locked(f) ? `Unlocks at level ${UNLOCK_LEVEL[f]}` : '',
            buy(f, coins(view.seedCost), !locked(f) && !view.seedLeft && view.coins >= view.seedCost),
            picture(itemOf(f, 2)),
          ),
      ).join('')}`,
      () =>
        onBuy(f => {
          if (act(() => game.sow(f))) {
            toast(`${FAMILY_NAMES[f]} sown`)
            dialog.close()
          }
        }),
    )

  const UPGRADES = [
    ['Deeper well', '5 more charges', 8],
    ['Quicker spring', 'Charges return faster', 8],
    ['Rich soil', 'Better finds', 8],
    ['Bigger satchel', 'One more slot', 4],
  ] as const
  const canUpgrade = (k: number) => view.upgrades[k]! < UPGRADES[k]![2] && view.coins >= upgradeCost(view.upgrades[k]!)
  const shop = () =>
    open(
      `<h2>Upgrades</h2>${UPGRADES.map(([name, note, max], k) => {
        const owned = view.upgrades[k]!
        return row(
          name,
          `${note}. Level ${owned} of ${max}.`,
          buy(k, owned >= max ? 'Max' : coins(upgradeCost(owned)), canUpgrade(k)),
        )
      }).join('')}`,
      () =>
        onBuy(k => {
          if (act(() => game.upgrade(k))) shop()
        }),
    )

  const diamonds = () =>
    open(
      `<h2>Diamonds</h2><p>Earn them from goals, levels, rare discoveries, daily visits and finished islands.</p>${row('Refill the Wellspring', `${view.wellCap} charges right away.`, buy(0, gems(REFILL_DIAMONDS), view.diamonds >= REFILL_DIAMONDS))}`,
      () =>
        onBuy(() => {
          if (act(() => game.refill())) dialog.close()
        }),
    )

  const goals = () => {
    const gifts = view.festivalGifts
    open(`<h2>Goals</h2><p>${view.goalSets ? 'Finish all three for a chest and a fresh set. Tomorrow they pay diamonds again.' : 'Finish all three for two chests and a fresh set.'}</p>${view.goals
      .map(g =>
        row(
          goalText(g.kind, g.need),
          `${g.have >= g.need ? 'Done' : `${g.have} of ${g.need}`}${meter(g.have, g.need || 1)}`,
        ),
      )
      .join('')}
      <h3>Weekly festival</h3><p>${gifts >= 8 ? 'All eight gifts are yours. A new festival starts on Monday.' : `Every merge earns points. ${view.festivalPoints} of ${view.festivalNeed} to gift ${gifts + 1} of 8.`}</p>${meter(gifts >= 8 ? 1 : view.festivalPoints, gifts >= 8 ? 1 : view.festivalNeed)}`)
  }

  const about = () =>
    open(`<h2>${islandName(view.island)}</h2><p>Island ${view.island}. You have ${view.stars} stars, and each one adds 1% light to every merge.</p>
      ${row('Clear the island', `${plural(view.fogTiles, 'foggy tile')} left`)}
      ${row(`Use ${view.starTaps} Wellspring draws or fewer`, `${view.taps} so far`)}
      ${row('Reach a Flow streak of 6', `Best here: ${view.islandStreak}`)}
      ${row('Sanctuary', view.sanctuary ? `Power ${view.sanctuary}. Your retired mosslings improve what the basket brings.` : 'Mosslings you leave on a finished island retire here and improve your basket.')}`)

  const menu = () =>
    open(
      `<h2>Settings</h2>
      ${row('Calm mode', 'Your Flow streak lasts for a few moves instead of a few seconds.', buy(0, view.calm ? 'Turn off' : 'Turn on'))}
      ${row('Sound', '', buy(1, sound.on ? 'Turn off' : 'Turn on'))}
      ${row('Start over', 'Erases this game for good.', buy(2, 'Erase', true, 'danger'))}
      <h3>How to play</h3><p>Drag an item next to two matching ones, or drop it on a match. Merges make light, and light clears fog. Items in fog can't move, but they can join a merge. Brambles clear when you merge beside them. Drop items on the satchel to keep them for the next island.</p>`,
      () =>
        onBuy(n => {
          if (n === 0) act(() => game.calm(!view.calm))
          if (n === 1) {
            sound.on = !sound.on
            save()
          }
          if (n === 2) {
            open(
              `<h2>Erase this game?</h2><p>Your islands, coins, diamonds and recipes will be gone.</p>${buy(0, 'Erase and start over', true, 'danger')}`,
              () =>
                onBuy(() => {
                  erased = true
                  clearSave()
                  location.reload()
                }),
            )
            return
          }
          menu()
        }),
    )

  /** The island gets its moment before any dialog covers it. */
  const finale = (stars: number, taps: number) => {
    const done = view.island
    toast('The fog is gone!', true)
    board.celebrate()
    for (let i = 0; i < 4; i++) for (const [k, s] of [5, 7, 9, 12].entries()) chime(s + i, i * 0.55 + k * 0.09, 0.09)
    setTimeout(
      () => {
        if (view.island === done && !dialog.open) islandDone(stars, taps)
      },
      CALM_UI ? 600 : 3400,
    )
  }
  const islandDone = (stars: number, taps: number) => {
    const packed = [...view.satchel].filter(Boolean)
    const friends = view.items.filter(i => familyOf(i) === FAMILY.creature && tierOf(i) > 2).length
    const wins = [true, taps <= view.starTaps, view.islandStreak >= 6]
    open(
      `<h2>${islandName(view.island)} is clear!</h2><p>${wins.map((w, i) => `<span class="star ${w ? 'won' : ''}" style="animation-delay:${0.25 + i * 0.4}s">★</span>`).join('')}</p>
      <p>${stars} of 3 stars, 5 diamonds and a chest. Next: ${islandName(view.island + 1)}, where the fog is thicker.</p>
      <h3>Coming with you</h3>${packed.length ? `<p class="packed">${packed.map(i => picture(i)).join('')}</p>` : '<p>Your satchel is empty. Everything else is left behind, so stay a little if you want to pack something.</p>'}
      ${friends ? `<p>${plural(friends, 'mossling')} will retire to the sanctuary and improve your basket.</p>` : ''}
      <div class="choices">${buy(0, 'Set sail')}${buy(1, 'Stay a little', true, 'quiet')}</div>`,
      () =>
        onBuy(n => {
          dialog.close()
          if (n === 0) sail()
        }),
    )
  }
  const sail = () => {
    act(() => game.nextIsland())
    toast(`Welcome to ${islandName(view.island)}`, true)
    if (homeOf(view.native) === view.island) toast(`New here: ${FAMILY_NAMES[view.native]}`)
  }

  // ── HUD ───────────────────────────────────────────────────────────────────
  let ordersShown = ''
  let satchelShown = ''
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
    button('well').disabled = view.charges === 0
    const finds = view.basket + view.gifts
    text('basket-count', finds ? `${finds} inside` : 'Empty')
    button('basket').disabled = finds === 0
    text('hint-cost', view.hintLeft ? `${HINT_DIAMONDS} diamonds` : 'Free')
    text('seed-note', view.seedLeft ? `${view.seedLeft} left` : `${view.seedCost} coins`)
    text('book-count', `${everything.filter(i => view.found(i)).length}/${everything.length}`)
    text('shop-note', UPGRADES.some((_, k) => canUpgrade(k)) ? 'Ready' : '')
    text('goals-count', `${view.goals.filter(g => g.need && g.have >= g.need).length}/3`)
    text(
      'fog-left',
      view.fogTiles
        ? `${view.dawn ? 'Dawn' : islandName(view.island)}: ${view.fogTiles} foggy`
        : 'Island clear. Set sail',
    )
    $('flow').hidden = view.streak < 1
    document.body.style.setProperty('--heat', String(Math.min(1, Math.max(0, view.streak - 1) / 8)))
    if (view.streak) {
      text('flow-text', `Flow ${view.streak} · ×${(view.percent / 100).toFixed(1)}`)
      fill('flow-bar', view.flowLeft / view.flowWindow)
    }
    const step = COACH[coach]
    $('coach').hidden = !step
    if (step) $('coach').firstElementChild!.textContent = step.text
    const ready = [...view.orders].map(o => view.items.some((x, i) => x === o && !view.fog[i]))
    const key = `${view.orders.join()}|${ready.join()}|${view.skipLeft > 0}`
    if (key !== ordersShown) {
      ordersShown = key
      $('orders').innerHTML = [...view.orders]
        .map(
          (o, n) =>
            `<div class="order ${ready[n] ? 'ready' : ''}"><button data-n="${n}" aria-label="${ready[n] ? 'Deliver' : 'Wanted:'} ${itemName(o)}" title="${itemName(o)}">${picture(o)}<small>${ready[n] ? 'Deliver' : itemName(o)}</small></button><button class="skip" data-skip="${n}" aria-label="Swap this order" ${view.skipLeft ? 'disabled' : ''}>↻ Swap</button></div>`,
        )
        .join('')
    }
    const slots = [...view.satchel].slice(0, view.satchelSlots)
    if (slots.join() !== satchelShown) {
      satchelShown = slots.join()
      $('satchel').innerHTML = slots
        .map(
          (item, n) =>
            `<button data-n="${n}" class="${item ? 'full' : ''}" aria-label="${item ? `Take out ${itemName(item)}` : 'Empty satchel slot'}">${item ? picture(item) : ''}</button>`,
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
  // A satchel item can be dragged to any tile. A plain click puts it near the middle.
  let packed = -1
  let ghost: HTMLElement | null = null
  const dropGhost = () => {
    ghost?.remove()
    ghost = null
    packed = -1
    board.setCursor(-1)
    board.attract(0)
  }
  $('satchel').addEventListener('pointerdown', e => {
    const b = (e.target as Element).closest('button')
    const slot = Number(b?.dataset.n ?? -1)
    if (!b || e.button !== 0 || packed >= 0 || !view.satchel[slot]) return
    packed = slot
    const from = { x: e.clientX, y: e.clientY }
    const id = e.pointerId
    const move = (m: PointerEvent) => {
      if (m.pointerId !== id) return
      if (!ghost && Math.hypot(m.clientX - from.x, m.clientY - from.y) > 8) {
        ghost = document.createElement('div')
        ghost.className = 'ghost'
        ghost.innerHTML = picture(view.satchel[slot]!)
        document.body.append(ghost)
        board.attract(view.satchel[slot]!)
      }
      if (!ghost) return
      const y = m.clientY - rise(m, Math.hypot(m.clientX - from.x, m.clientY - from.y))
      ghost.style.transform = `translate(${m.clientX - 36}px, ${y - 36}px)`
      board.setCursor(board.pick(m.clientX, y), true)
    }
    const end = (u: PointerEvent) => {
      if (u.pointerId !== id) return
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', end)
      removeEventListener('pointercancel', end)
      const dragged = ghost !== null
      dropGhost()
      if (!dragged || u.type !== 'pointerup') return
      const to = board.pick(u.clientX, u.clientY - rise(u, Math.hypot(u.clientX - from.x, u.clientY - from.y)))
      if (to < 0 || overSatchel(u.clientX, u.clientY)) return
      if (view.open(to)) act(() => game.unpack(slot, to), noRoom)
      else toast('Drop it on an empty tile')
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', end)
    addEventListener('pointercancel', end)
  })
  $('satchel').addEventListener('click', e => {
    const b = (e.target as Element).closest('button')
    if (!b) return
    const slot = Number(b.dataset.n)
    if (view.satchel[slot]) act(() => game.unpack(slot), 'No room on the island')
    else toast('Drop an item here to take it with you')
  })
  $('coach').lastElementChild!.addEventListener('click', () => {
    coach = COACH.length
    draw()
    save()
  })

  const noRoom = 'No room. Merge, sell or store something.'
  const hasRoom = () => view.items.some((_, i) => view.open(i))
  const tapWell = () => act(() => game.well(), hasRoom() ? 'The Wellspring is resting' : noRoom)
  const tapBasket = () => act(() => game.basket(), noRoom)
  /** One draw on press, then a steady stream while held. */
  const pour = (id: string, once: () => boolean) => {
    let timer = 0
    const stop = () => clearInterval(timer)
    button(id).addEventListener('pointerdown', e => {
      if (e.button !== 0) return
      once()
      stop()
      timer = window.setInterval(() => {
        if (!once()) stop()
      }, 230)
    })
    for (const end of ['pointerup', 'pointerleave', 'pointercancel']) button(id).addEventListener(end, stop)
    // Keyboard presses arrive as clicks without a pointer.
    button(id).addEventListener('click', e => {
      if (e.detail === 0) once()
    })
  }
  pour('well', tapWell)
  pour('basket', tapBasket)
  $('hint').addEventListener('click', () => {
    const broke = view.hintLeft > 0 && view.diamonds < HINT_DIAMONDS
    act(
      () => game.hint(),
      broke ? `Next free hint in ${Math.ceil(view.hintLeft / 1000)} s` : 'No merges yet. Draw from the Wellspring.',
    )
  })
  $('seeds').addEventListener('click', seeds)
  $('book').addEventListener('click', recipes)
  $('shop').addEventListener('click', shop)
  $('goals').addEventListener('click', goals)
  $('diamonds-button').addEventListener('click', diamonds)
  $('menu').addEventListener('click', menu)
  $('fog-left').addEventListener('click', () => (view.fogTiles ? about() : islandDone(view.lastStars, view.taps)))

  // ── Selecting and dragging ────────────────────────────────────────────────
  const info = $('info')
  const canLift = (cell: number) => cell >= 0 && view.items[cell]! > 0 && view.fog[cell] === 0
  const use = (cell: number): (() => number) | null => {
    const family = familyOf(view.items[cell] ?? 0)
    if (!canLift(cell)) return null
    if (view.isRipe(cell)) return () => game.harvest(cell)
    if (family === FAMILY.orb) return () => game.orb(cell)
    if (family === FAMILY.chest) return () => game.openChest(cell)
    return null
  }
  const releaseLabel = (cell: number) => {
    const n = game.orbReach(cell)
    return n ? `Release: clears ${plural(n, 'tile')}` : 'Release light'
  }
  let selected = -1
  const select = (cell: number) => {
    selected = cell
    const item = view.items[cell] ?? 0
    const thorny = (view.thorns[cell] ?? 0) > 0
    info.hidden = cell < 0 || (!item && !thorny)
    if (info.hidden) return
    const foggy = view.fog[cell]! > 0
    const at = board.screen(cell)
    const label =
      familyOf(item) === FAMILY.orb ? releaseLabel(cell) : familyOf(item) === FAMILY.chest ? 'Open' : 'Pick orb'
    info.innerHTML = thorny
      ? `<span>Bramble: ${foggy ? 'clear the fog, then ' : ''}merge beside it</span>`
      : `<span>${itemName(item)}${foggy ? ' (in fog)' : ''}</span>${use(cell) ? `<button data-do="use">${label}</button>` : ''}${foggy ? '' : `<button data-do="sell">Sell ${3 ** (tierOf(item) - 1)}</button>`}`
    info.querySelector('[data-do=use]')?.addEventListener('click', () => {
      const f = use(cell)
      if (f) act(f, noRoom)
    })
    const sell = info.querySelector<HTMLButtonElement>('[data-do=sell]')
    sell?.addEventListener('click', () => {
      // Anything that took work to make asks first.
      if (tierOf(item) < 3 || sell.dataset.sure) act(() => game.sell(cell))
      else {
        sell.dataset.sure = 'yes'
        sell.textContent = `Really sell for ${3 ** (tierOf(item) - 1)}?`
      }
    })
    const half = info.offsetWidth / 2 + 8
    info.style.left = `${Math.max(half, Math.min(innerWidth - half, at.x))}px`
    info.style.top = `${at.y - 8}px`
  }
  /** A tap picks a ripe bloom at once. Anything else shows its name first, and a second tap uses it. */
  const tap = (cell: number) => {
    const f = use(cell)
    if (f && (view.isRipe(cell) || selected === cell)) act(f, noRoom)
    else select(cell)
  }
  const drop = (from: number, to: number) => {
    if (to < 0 || to === from) board.settle(from)
    else if (game.move(from, to)) settle()
    else {
      board.settle(from)
      toast(
        view.fog[to]
          ? 'That tile is still in fog'
          : view.thorns[to]
            ? 'Brambles are in the way. Merge beside them.'
            : 'You need three to merge',
      )
    }
  }
  /** Under a finger, the item floats higher the further it is dragged, so it stays in view. */
  const rise = (e: PointerEvent, travelled: number) =>
    e.pointerType === 'touch' ? Math.max(0, Math.min(46, Math.abs(travelled) - 8)) : 0
  const overSatchel = (x: number, y: number) => {
    const r = $('satchel').getBoundingClientRect()
    return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8
  }
  let held = -1
  let pressed = -1
  let pointer = -1
  let startX = 0
  let startY = 0
  let dragging = false
  let furthest = 0
  const lifting = (e: PointerEvent) => {
    furthest = Math.max(furthest, Math.hypot(e.clientX - startX, e.clientY - startY))
    return rise(e, furthest)
  }
  canvas.addEventListener('pointerdown', e => {
    if (pointer !== -1 || e.button !== 0) return
    pressed = selected
    select(-1)
    board.setCursor(-1)
    held = board.pick(e.clientX, e.clientY)
    pointer = e.pointerId
    startX = e.clientX
    startY = e.clientY
    dragging = false
    furthest = 0
    canvas.setPointerCapture(pointer)
  })
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== pointer || !canLift(held)) return
    if (!dragging && Math.hypot(e.clientX - startX, e.clientY - startY) > 8) {
      dragging = true
      board.attract(view.items[held]!)
    }
    if (!dragging) return
    const y = e.clientY - lifting(e)
    board.drag(held, e.clientX, y)
    const over = overSatchel(e.clientX, e.clientY)
    $('satchel').classList.toggle('over', over)
    board.setCursor(over ? -1 : board.pick(e.clientX, y), true)
  })
  const release = (e: PointerEvent, cancelled: boolean) => {
    if (e.pointerId !== pointer) return
    const from = held
    held = -1
    pointer = -1
    board.setCursor(-1)
    board.attract(0)
    $('satchel').classList.remove('over')
    if (from < 0) return
    if (dragging && !cancelled && overSatchel(e.clientX, e.clientY)) {
      board.settle(from)
      act(() => game.store(from), 'Your satchel is full')
    } else if (dragging) drop(from, cancelled ? -1 : board.pick(e.clientX, e.clientY - lifting(e)))
    else if (!cancelled) {
      selected = pressed
      tap(from)
    }
    dragging = false
  }
  canvas.addEventListener('pointerup', e => release(e, false))
  canvas.addEventListener('pointercancel', e => release(e, true))

  // The whole board also works from the keyboard.
  let cursor = 40
  let lifted = -1
  const lift = (cell: number) => {
    lifted = cell
    board.attract(cell < 0 ? 0 : view.items[cell]!)
  }
  canvas.addEventListener('keydown', e => {
    const x = cursor % W
    const y = Math.floor(cursor / W)
    if (e.key === 'ArrowLeft' && x > 0) cursor--
    else if (e.key === 'ArrowRight' && x < W - 1) cursor++
    else if (e.key === 'ArrowUp' && y > 0) cursor -= W
    else if (e.key === 'ArrowDown' && y < CELLS / W - 1) cursor += W
    else if (e.key === 'Enter' || e.key === ' ') {
      if (lifted >= 0) {
        const from = lifted
        lift(-1)
        drop(from, cursor)
      } else if (canLift(cursor)) {
        lift(cursor)
        select(cursor)
      }
    } else if (e.key === 'Escape') {
      lift(-1)
      select(-1)
    } else if (e.key === 'u') {
      const f = use(cursor)
      if (f) act(f, noRoom)
    } else if (e.key === 's') act(() => game.store(cursor), 'Nothing to store, or your satchel is full')
    else if (e.key === 'w') tapWell()
    else if (e.key === 'b') tapBasket()
    else return
    e.preventDefault()
    board.setCursor(cursor, lifted >= 0)
  })
  canvas.addEventListener('blur', () => {
    lift(-1)
    board.setCursor(-1)
  })

  // ── Time ──────────────────────────────────────────────────────────────────
  // Wall time, not frame time, so a hidden tab counts as time away.
  let last = Date.now()
  let prev = performance.now()
  let sinceSave = 0
  const newDay = () => {
    const day = localDay()
    if (day > view.lastDay) act(() => game.claimDay(day))
  }
  const loop = (now: number) => {
    const wall = Date.now()
    const ms = Math.max(0, wall - last)
    last = wall
    game.tick(ms)
    view = game.view()
    board.ripen(view)
    draw()
    // The first frame can carry a time from before `prev` was set.
    board.frame(Math.max(0, Math.min(0.1, (now - prev) / 1000)), dragging ? held : lifted)
    prev = now
    sinceSave += ms
    if (sinceSave > 10_000) {
      sinceSave = 0
      save()
      newDay()
    }
    requestAnimationFrame(loop)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save()
  })
  addEventListener('pagehide', save)
  newDay()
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
