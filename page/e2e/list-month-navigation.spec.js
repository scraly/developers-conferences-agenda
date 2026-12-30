import { test, expect } from '@playwright/test'

const LIST_URL = '/#/2025/list'

const monthButton = (page, name) => page
  .getByRole('navigation', { name: 'Go to month' })
  .getByRole('button', { name })

const monthTitle = (page, month) => page.getByRole('heading', { name: `${month} Events:` })

// The title has to be at the top of the window, below the sticky month navigation
const expectScrolledTo = async (page, month) => {
  await expect.poll(async () => {
    const title = await monthTitle(page, month).boundingBox()
    const navigation = await page.locator('.month-navigation').boundingBox()
    const distance = title.y - (navigation.y + navigation.height)
    return navigation.y === 0 && distance >= 0 && distance < 60
  }).toBe(true)
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-05-15T12:00:00Z'))
})

for (const [device, viewport] of Object.entries({
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
})) {
  test(`scrolls to a month and back on ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto(LIST_URL)
    await expectScrolledTo(page, 'May')

    await monthButton(page, 'October').click()
    await expectScrolledTo(page, 'October')
    await expect(page).toHaveURL(/month=10/)
    await expect(monthButton(page, 'October')).toHaveAttribute('aria-current', 'true')

    await page.mouse.wheel(0, -3000)
    await monthButton(page, 'October').click()
    await expectScrolledTo(page, 'October')

    await monthButton(page, 'February').click()
    await expectScrolledTo(page, 'February')

    await page.goBack()
    await expectScrolledTo(page, 'October')
  })
}

test('opens the list at the month of the URL and keeps the filters', async ({ page }) => {
  await page.goto(`${LIST_URL}?custom=one&month=9`)
  await expectScrolledTo(page, 'September')

  await monthButton(page, 'March').click()
  await expectScrolledTo(page, 'March')
  await expect(page).toHaveURL(/custom=one/)
})

test('falls back to the current month when the month of the URL is not valid', async ({ page }) => {
  await page.goto(`${LIST_URL}?month=13`)
  await expectScrolledTo(page, 'May')
})

test('has no month links when the list is sorted by attendees', async ({ page }) => {
  await page.goto(`${LIST_URL}?sort=attendees`)
  await expect(page.locator('.event-list-entry').first()).toBeVisible()
  await expect(page.locator('.month-navigation')).toHaveCount(0)
})
