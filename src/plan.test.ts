import { strict as assert } from 'node:assert'
import test from 'node:test'
import { moods, picks } from './picks.ts'
import {
  activityNames,
  bestDrying,
  clock,
  closestDryStart,
  dailyPlan,
  dryingRate,
  duration,
  estimate,
  range,
  sunny,
  wet,
} from './plan.ts'
import { cities, sampleWeather } from './weather.ts'

const day = sampleWeather(cities[0], Date.parse('2026-12-21')).days[0]

test('a missed cutoff offers the smallest feasible same-day change, never a past start', () => {
  const dry = (start: number) => ({ start, end: start + 2, progress: 1, reason: 'dry' as const })
  const starts = {
    10: dry(10),
    10.75: dry(10.75),
    11: { start: 11, end: 12, progress: 0.5, reason: 'rain' as const },
    11.25: dry(11.25),
    15: { start: 15, end: 17, progress: 0.9, reason: 'sunset' as const },
  }
  assert.equal(closestDryStart(starts, 15, 0)?.start, 11.25)
  assert.equal(closestDryStart(starts, 11, 10)?.start, 10.75)
  assert.equal(closestDryStart(starts, 11, 10.9)?.start, 11.25)
  assert.equal(closestDryStart(starts, 11, 11.1), undefined)
  assert.equal(closestDryStart(starts, 10, 9), undefined)
  assert.equal(closestDryStart(starts, 15, 13), undefined)
})

test('the earliest available time rounds forward and a successful window ends in daylight', () => {
  const window = bestDrying(day, 'Cotton shirt', 10.1)
  assert.ok(window)
  assert.ok(window.start >= 10.25 && Number.isInteger(window.start * 4))
  assert.ok(window.start < window.end && window.end <= day.sunset)
  assert.equal(window.reason, 'dry')
  assert.equal(window.progress, 1)
  assert.deepEqual(window, estimate(day, 'Cotton shirt', window.start))
})

test('heavier laundry takes longer in the same conditions, with partial progress at sunset', () => {
  const shirt = estimate(day, 'Cotton shirt', 10)
  const jeans = estimate(day, 'Jeans', 10)
  const hoodie = estimate(day, 'Hoodie', 10)
  assert.ok(shirt.end < jeans.end && jeans.end < hoodie.end)
  assert.equal(hoodie.reason, 'dry')
  const late = estimate(day, 'Blanket', 15)
  assert.equal(late.reason, 'sunset')
  assert.equal(late.end, day.sunset)
  assert.ok(late.progress > 0 && late.progress < 1)
})

test('rain interrupts drying and the planner finds a second window after the shower', () => {
  const showers = {
    ...day,
    hours: day.hours.map((h) => (h.time === 11 ? { ...h, code: 61, rain: 10 } : h)),
  }
  const interrupted = estimate(showers, 'Cotton shirt', 10)
  assert.equal(interrupted.reason, 'rain')
  assert.equal(interrupted.end, 11)
  assert.ok(interrupted.progress > 0 && interrupted.progress < 1)
  const later = bestDrying(showers, 'Cotton shirt', 10)
  assert.ok(later && later.start >= 12)
  assert.equal(later.reason, 'dry')
})

test('dense fog, high rain probability and darkness suppress drying and sunlight', () => {
  const noon = day.hours[12]
  assert.ok(sunny(noon) && dryingRate(noon) > 0)
  assert.ok(!wet({ ...noon, rain: 39 }))
  for (const hour of [{ ...noon, visibility: 0.2 }, { ...noon, rain: 40 }, day.hours[22]]) {
    assert.equal(dryingRate(hour), 0)
    assert.equal(sunny(hour), false)
  }
  assert.equal(bestDrying(day, 'Hoodie', 22), undefined)
  const night = estimate(day, 'Hoodie', 22)
  assert.equal(night.reason, 'sunset')
  assert.equal(night.progress, 0)
  assert.ok(night.end >= night.start)
})

test('daily plan respects selections, local light, drying estimates and chronological order', () => {
  assert.deepEqual(dailyPlan(day, [], 'Jeans'), [])
  const selection = [6, 3, 1, 2, 0]
  const plan = dailyPlan(day, selection, 'Jeans')
  assert.deepEqual(new Set(plan.map((a) => a.id)), new Set(selection))
  for (const [index, activity] of plan.entries()) {
    assert.equal(activity.title, activityNames[activity.id])
    assert.ok(
      activity.start !== undefined && activity.end !== undefined && activity.start < activity.end,
    )
    assert.ok(activity.start >= (plan[index - 1]?.start ?? day.sunrise))
    if (activity.id === 0) assert.equal(activity.end, bestDrying(day, 'Jeans')?.end)
    if (activity.id === 2) assert.ok(sunny(day.hours[activity.start]))
    if (activity.id === 6) assert.ok(Math.abs(activity.start - day.sunset) <= 0.125)
  }
})

test('all-day rain keeps indoor plans and leaves outdoor activities unscheduled', () => {
  const rain = { ...day, hours: day.hours.map((h) => ({ ...h, rain: 95 })) }
  assert.equal(bestDrying(rain, 'Cotton shirt'), undefined)
  const plan = dailyPlan(
    rain,
    activityNames.map((_, i) => i),
    'Cotton shirt',
  )
  assert.equal(plan.length, activityNames.length)
  assert.deepEqual(
    plan.filter((a) => a.start !== undefined).map((a) => a.id),
    [1, 6],
  )
  for (const activity of plan.slice(2)) {
    assert.equal(activity.start, undefined)
    assert.equal(activity.end, undefined)
  }
})

test('sun activities exclude elapsed sunshine and clip a spell already in progress', () => {
  const noon = dailyPlan(day, [2], 'Cotton shirt', 12.25)[0]
  assert.ok(noon.start != null && noon.start >= 12.25)
  assert.ok(dailyPlan(day, [2, 5], 'Cotton shirt', 18).every((a) => a.start === undefined))
})

test('clock labels round minutes, switch at noon and suppress redundant suffixes', () => {
  assert.equal(clock(0), '12:00 am')
  assert.equal(clock(11.999), '12:00 pm')
  assert.equal(clock(17.499), '5:30 pm')
  assert.equal(clock(24), '12:00 am')
  assert.equal(range(11.25, 12), '11:15 am – 12:00 pm')
  assert.equal(range(12, 14.5), '12:00 – 2:30 pm')
  assert.equal(duration(0), '0m')
  assert.equal(duration(0.75), '45m')
  assert.equal(duration(2.25), '2h 15m')
})

test('each mood has a pairing even with all filters enabled', () => {
  assert.equal(new Set(picks.map((p) => p.id)).size, picks.length)
  for (const mood of moods) {
    assert.ok(
      picks.some((p) => p.mood === mood && p.quick && p.vegan && p.caffeineFree),
      mood,
    )
  }
  for (const pick of picks) {
    assert.ok(pick.food.minutes > 0 && pick.drink.minutes > 0)
    assert.equal(pick.quick, pick.food.minutes <= 15 && pick.drink.minutes <= 15)
  }
})
