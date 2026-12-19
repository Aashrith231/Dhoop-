import test from 'node:test'
import assert from 'node:assert/strict'
import { handler } from './function/index.mjs'
import { cities, loadWeather, sampleWeather } from '../src/weather.ts'

test('regional validation, Lambda cache, frontend parsing and direct fallback', async (t) => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-21T06:00Z'))
  const endpoint = 'https://example.test/forecast'
  const city = cities[0]
  const time = sampleWeather(city).days.flatMap((day) =>
    day.hours.map((hour) => day.date + 'T' + String(hour.time).padStart(2, '0') + ':00'),
  )
  let upstream = 0
  let unavailable = false
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input)
    if (url.origin + url.pathname === endpoint) {
      if (unavailable) return new Response(null, { status: 502 })
      const result = await handler({ queryStringParameters: Object.fromEntries(url.searchParams) })
      return new Response(result.body, { status: result.statusCode })
    }
    assert.equal(url.origin, 'https://api.open-meteo.com')
    assert.equal(url.searchParams.get('timezone'), 'Asia/Kolkata')
    upstream++
    const hourly = { time }
    for (const field of url.searchParams.get('hourly').split(',')) hourly[field] = Array(168).fill(12)
    return Response.json({ hourly })
  })
  assert.equal((await handler({})).statusCode, 400)
  const load = () => loadWeather(city, undefined, endpoint)
  assert.equal((await load()).source, 'live')
  assert.equal((await load()).days[6].hours[23].temp, 12)
  assert.equal(upstream, 1)
  unavailable = true
  assert.equal((await load()).source, 'live')
  assert.equal(upstream, 2)
})
