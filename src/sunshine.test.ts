import { strict as assert } from 'node:assert'
import test from 'node:test'
import { longestRemainingSunshine, nextSunshine, remainingSunshine } from './sunshine.ts'

const days = ['2026-12-20', '2026-12-21', '2026-12-22'].map((date) => ({ date }))
const morning = { start: 8, end: 10 }
const afternoon = { start: 14, end: 15 }

test('the homepage skips ended spells, then checks tomorrow and later forecast days', () => {
  const week = [[morning, afternoon], [{ start: 8, end: 17 }], []]
  assert.equal(nextSunshine(days, week, 10).text, 'Today · 2:00 – 3:00 pm')
  assert.deepEqual(nextSunshine(days, week, 16), {
    title: 'Next expected sunshine',
    index: 1,
    text: 'Tomorrow · 8:00 am – 5:00 pm',
  })
  const later = nextSunshine(days, [[morning], [], [afternoon]], 22)
  assert.equal(later.index, 2)
  assert.match(later.text, /^Tue,? 22 Dec · 2:00 – 3:00 pm$/)
})

test('a sunny spell in progress is shown until its end, never from a past start', () => {
  const week = [[morning]]
  for (const now of [8, 9.75]) {
    assert.deepEqual(nextSunshine(days, week, now), {
      index: 0,
      title: 'Sunshine expected now',
      text: 'Until 10:00 am',
    })
  }
  assert.equal(nextSunshine(days, week, 10).title, 'No sunny spells forecast')
  assert.equal(nextSunshine(days, [[], [], []], 7).title, 'No sunny spells forecast')
})

test('the sun card compares only remaining hours and leaves the source forecast intact', () => {
  const windows = [morning, afternoon]
  assert.deepEqual(remainingSunshine(windows, 9.5), [{ start: 9.5, end: 10 }, afternoon])
  assert.deepEqual(longestRemainingSunshine(windows, 9.5), afternoon)
  assert.equal(longestRemainingSunshine(windows, 15), undefined)
  assert.deepEqual(longestRemainingSunshine(windows, 0), { start: 8, end: 10 })
})
