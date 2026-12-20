import assert from 'node:assert/strict'
import test from 'node:test'
import { drivingWindow, visibilityLabel } from './driving.ts'
import { cities, sampleWeather } from './weather.ts'

function clearDays() {
  return sampleWeather(cities[0], Date.parse('2026-12-20')).days.map((day) => ({
    ...day,
    sunrise: 7.2,
    sunset: 17.5,
    hours: day.hours.map((h) => ({ ...h, temp: 12, wind: 6, visibility: 8, rain: 0, code: 3 })),
  }))
}

test('driving skips fog, compares the worse of both hours and keeps the earlier tie', () => {
  const days = clearDays()
  const hours = days[0].hours
  hours[8].code = 45
  hours[9].visibility = 0.6
  hours[11].visibility = 20
  hours[12].visibility = 12
  hours[13].visibility = 12
  const result = drivingWindow(days, 0, 7)
  assert.deepEqual(result.slot, { start: 11, end: 13, visibility: 12 })
  assert.match(result.reason, /fog/i)
  assert.equal(drivingWindow(days, 0, 11.2).slot?.start, 12)
  assert.equal(drivingWindow(days, 0, 15.1).slot, undefined)
  assert.equal(drivingWindow(days, 1, 22).slot?.start, 8)
})

test('snow and freezing precipitation suppress later suggestions across midnight', () => {
  for (const code of [48, 56, 57, 66, 67, 71, 73, 75, 77, 85, 86]) {
    const days = clearDays()
    days[0].hours[17].code = code
    assert.equal(drivingWindow(days, 1, 0).slot, undefined)
    assert.match(drivingWindow(days, 1, 0).reason, /ice/)
    assert.ok(drivingWindow(days, 2, 0).slot)
  }
})

test('no suggestion after overnight snow or with poor conditions, missing data or isolated clear hours', () => {
  for (const change of [
    { code: 45 },
    { code: 71 },
    { code: 61 },
    { code: 95 },
    { visibility: 4.99 },
    { visibility: NaN },
    { temp: 2 },
    { wind: 40 },
    { rain: 40 },
  ]) {
    const days = clearDays()
    for (const hour of days[0].hours) if (hour.time % 2 === 0) Object.assign(hour, change)
    assert.equal(drivingWindow(days, 0, 0).slot, undefined)
  }
  const days = clearDays()
  days[0].hours[1].code = 73
  assert.equal(drivingWindow(days, 0, 9).slot, undefined)
  assert.equal(visibilityLabel(0.4), '400 m')
  assert.equal(visibilityLabel(4.99), '4.9 km')
})
