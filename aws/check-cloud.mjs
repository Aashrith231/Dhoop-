// Exercise the public site in a fresh profile. No writes to any household.
import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'

const [site, planner] = process.argv.slice(2)
assert.match(site ?? '', /^https:\/\/main\.[a-z0-9]+\.amplifyapp\.com$/)
assert.match(planner ?? '', /^https:\/\/[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com\/planner$/)
const browser = await chromium.launch({ channel: process.env.DHOOP_BROWSER || 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(20000)
  const matches = (r) => r.url() === planner && r.request().method() === 'POST'
  const [response] = await Promise.all([
    page.waitForResponse(matches),
    page.goto(site, { waitUntil: 'domcontentloaded' }),
  ])
  assert.equal(response.status(), 200)
  assert.equal(response.headers()['access-control-allow-origin'], site)
  const data = await response.json()
  assert.equal(data.service?.engine, 'Lambda')
  assert.equal(data.service.storage, 'DynamoDB')
  assert.equal(data.forecast?.source, 'live')
  assert.equal(data.forecast.days.length, 7)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('DynamoDB · Details').click()
  await page.getByText('Lambda', { exact: true }).waitFor()
  await button('Done').click()
  await button('Ask Dhoop').click()
  await button('Kal hoodie sukh jayegi?').click()
  await button('Send question').click()
  await page.getByRole('link', { name: 'Check laundry' }).click()
  await button('Hoodie').waitFor()
  assert.equal(await button('Hoodie').getAttribute('aria-pressed'), 'true')
  await button('DynamoDB · Details').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  console.log('Amplify, API Gateway CORS, Lambda, DynamoDB, live weather and mobile laundry passed.')
} finally {
  await browser.close()
}
