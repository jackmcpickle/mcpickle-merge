import { expect, test } from '@playwright/test'
import { boardCamera, cellPos, frameBoard } from '../src/camera.ts'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.locator('html[data-ready=true]').waitFor()
})

test('first merge, then the save survives a reload', async ({ page }) => {
  const problems: string[] = []
  page.on('pageerror', e => problems.push(e.message))
  await expect(page.locator('#book-count')).toHaveText('0/44')
  await page.locator('#board').focus()
  for (const key of ['ArrowDown', 'ArrowRight', 'ArrowRight', 'Enter', 'ArrowUp', 'ArrowLeft', 'Enter'])
    await page.keyboard.press(key)
  await expect(page.locator('#book-count')).toHaveText('1/44')
  await page.reload()
  await expect(page.locator('#book-count')).toHaveText('1/44')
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
  const size = page.viewportSize()!
  const camera = boardCamera()
  frameBoard(camera, size.width, size.height)
  const at = (cell: number) => {
    const p = cellPos(cell).project(camera)
    return [((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height] as const
  }
  await page.mouse.move(...at(51))
  await page.mouse.down()
  await page.mouse.move(...at(41), { steps: 4 })
  await page.mouse.move(...at(40), { steps: 4 })
  await page.mouse.up()
  await expect(page.locator('#flow')).toBeVisible()
  await expect(page.locator('#book-count')).toHaveText('1/44')
})
