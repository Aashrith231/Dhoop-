import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  cities,
  loadWeather,
  sampleWeather,
  searchCities,
  sunPosition,
  timeIST,
  todayIST,
} from './weather.ts'

const delhi = cities[0]

test('IST rolls over at 18:30 UTC, including across calendar years', () => {
  const midnight = Date.parse('2026-12-31T18:30:00Z')
  assert.equal(todayIST(midnight - 1), '2026-12-31')
  assert.equal(todayIST(midnight), '2027-01-01')
  assert.equal(timeIST(midnight), 0)
  assert.equal(timeIST(midnight + 90 * 60_000), 1.5)
  assert.equal(sampleWeather(delhi, midnight - 1).days[6].date, '2027-01-06')
})

test('winter noon sun is in the south and sunrise is later in India’s west', () => {
  const date = '2026-12-21'
  const at = Date.parse(date)
  const noon = sunPosition(delhi, date, 12.25)
  assert.ok(noon.altitude > 37 && noon.altitude < 39)
  assert.ok(noon.azimuth > 175 && noon.azimuth < 185)
  const day = sampleWeather(delhi, at).days[0]
  assert.ok(day.sunrise > 7 && day.sunrise < 7.5)
  assert.ok(day.sunset > 17 && day.sunset < 18)
  assert.ok(sampleWeather({ ...delhi, lon: 92 }, at).days[0].sunrise < day.sunrise)
  assert.equal(day.hours[1].radiation, 0)
})

test('live forecast, incomplete data, cache isolation and offline geocoding', async (t) => {
  const now = Date.parse('2026-12-21T12:00:00+05:30')
  t.mock.method(Date, 'now', () => now)
  const time = sampleWeather(delhi).days.flatMap((day) =>
    day.hours.map((h) => day.date + 'T' + String(h.time).padStart(2, '0') + ':00'),
  )
  const fill = (n: number) => Array<number>(168).fill(n)
  const hourly = {
    time,
    temperature_2m: fill(22),
    apparent_temperature: fill(17),
    relative_humidity_2m: fill(50),
    wind_speed_10m: fill(5),
    cloud_cover: fill(60),
    precipitation_probability: fill(20),
    shortwave_radiation_instant: fill(100),
    weather_code: fill(2),
    visibility: fill(800),
  }
  const storage = new Map<string, string>()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { setItem: storage.set.bind(storage), getItem: storage.get.bind(storage) },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ hourly }))
  const live = await loadWeather(delhi)
  assert.equal(live.source, 'live')
  assert.equal(live.days[6].hours[23].visibility, 0.8)
  hourly.weather_code.pop()
  assert.equal((await loadWeather(delhi)).source, 'cached')
  fetch.mock.mockImplementation(async () => {
    throw new Error('offline')
  })
  assert.equal((await loadWeather(cities[1])).source, 'sample')
  assert.equal((await loadWeather(delhi)).source, 'cached')
  assert.equal((await searchCities('delhi'))[0].name, 'New Delhi')
  t.mock.method(Date, 'now', () => now + 86_400_000)
  assert.equal((await loadWeather(delhi)).source, 'sample')
})
