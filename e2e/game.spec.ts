import { readFileSync } from 'node:fs'
import { type Page, expect, test } from '@playwright/test'
import { boardCamera, cellPos, frameBoard } from '../src/camera.ts'
import { Engine } from '../src/engine.ts'

/** Reloads into a game with these save words changed. */
async function playFrom(page: Page, change: (words: Uint32Array) => void) {
  const engine = await Engine.load(readFileSync('dist/engine.wasm'))
  const words = Uint32Array.from(engine.start(5).view().words)
  change(words)
  const save = JSON.stringify({ at: Date.now(), sound: false, coach: 99, words: [...words] })
  // The page saves as it unloads, so the new save has to go in before the next one starts.
  await page.addInitScript(s => localStorage.setItem('driftlight.save', s), save)
  await page.reload()
  await page.locator('html[data-ready=true]').waitFor()
}
/** Where a tile is on the screen. */
function tileAt(page: Page, cell: number) {
  const size = page.viewportSize()!
  const camera = boardCamera()
  frameBoard(camera, size.width, size.height)
  const p = cellPos(cell).project(camera)
  return [((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height] as const
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.locator('html[data-ready=true]').waitFor()
})

test('first merge, then the save survives a reload', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', e => problems.push(e.message))
  await expect(page.locator('#book-count')).toHaveText('0/80')
  await page.locator('#board').focus()
  for (const key of ['ArrowDown', 'ArrowRight', 'ArrowRight', 'Enter', 'ArrowUp', 'ArrowLeft', 'Enter'])
    await page.keyboard.press(key)
  await expect(page.locator('#book-count')).toHaveText('1/80')
  await page.reload()
  await expect(page.locator('#book-count')).toHaveText('1/80')
  expect(problems).toEqual([])
})

test('the Wellspring spends a charge and dialogs open', async ({ page }) => {
  await page.locator('#well').click()
  await expect(page.locator('#charges')).toHaveText('39/40')
  for (const id of ['seeds', 'book', 'shop', 'goals', 'fog-left', 'diamonds-button', 'menu']) {
    await page.locator(`#${id}`).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('button', { name: 'Close' }).click()
  }
})

test('dragging an item onto a match merges it', async ({ page }) => {
  // In calm mode the Flow streak waits for the player, so a slow machine can't miss it.
  await playFrom(page, w => (w[11] = 1))
  const at = (cell: number) => tileAt(page, cell)
  await page.mouse.move(...at(51))
  await page.mouse.down()
  await page.mouse.move(...at(41), { steps: 4 })
  await page.mouse.move(...at(40), { steps: 4 })
  await page.mouse.up()
  await expect(page.locator('#flow')).toBeVisible()
  await expect(page.locator('#book-count')).toHaveText('1/80')
})

test('a satchel item can be dragged onto the island and merge there', async ({ page }) => {
  // One seed in the satchel, beside the two that start side by side.
  await playFrom(page, w => {
    w[38 + 51] = 0
    w[220] = 17
    w[11] = 1
  })
  const slot = (await page.locator('#satchel button').first().boundingBox())!
  await page.mouse.move(slot.x + 20, slot.y + 20)
  await page.mouse.down()
  await page.mouse.move(...tileAt(page, 50), { steps: 4 })
  await page.mouse.move(...tileAt(page, 41), { steps: 4 })
  await page.mouse.up()
  await expect(page.locator('#satchel button.full')).toHaveCount(0)
  await expect(page.locator('#flow')).toBeVisible()
})

test('selling something good asks first', async ({ page }) => {
  await playFrom(page, w => (w[38 + 51] = 20))
  await page.mouse.click(...tileAt(page, 51))
  await page.getByRole('button', { name: 'Sell 27' }).click()
  await page.getByRole('button', { name: 'Really sell for 27?' }).click()
  await expect(page.locator('#info')).toBeHidden()
})

test('clearing the last fog celebrates, then offers the next island', async ({ page }) => {
  await playFrom(page, w => {
    w.fill(0, 119, 200)
    w[119] = 1
  })
  await page.mouse.move(...tileAt(page, 51))
  await page.mouse.down()
  await page.mouse.move(...tileAt(page, 41), { steps: 6 })
  await page.mouse.up()
  await expect(page.getByRole('dialog')).toContainText('Meadow Rest is clear!')
  await page.getByRole('button', { name: 'Set sail' }).click()
  await expect(page.locator('#fog-left')).toContainText('Long Shore')
})
