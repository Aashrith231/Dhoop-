import { clock, dateText, range } from './plan.ts'
import type { Day } from './weather.ts'

export type SunshineWindow = { start: number; end: number }

// Intervals are in IST. An hour ending at 10 is no longer useful at 10:00.
export function remainingSunshine(windows: SunshineWindow[], from: number) {
  return windows
    .filter(({ end }) => end > from)
    .map(({ start, end }) => ({ start: Math.max(from, start), end }))
}

export function longestRemainingSunshine(windows: SunshineWindow[], from: number) {
  return remainingSunshine(windows, from)
    .sort((a, b) => b.end - b.start - (a.end - a.start))
    .at(0)
}

export function nextSunshine(days: Pick<Day, 'date'>[], sunshine: SunshineWindow[][], now: number) {
  for (const [index, day] of days.entries()) {
    const [next] = remainingSunshine(sunshine[index] ?? [], index === 0 ? now : 0)
    if (!next) continue
    if (index === 0 && next.start === now) {
      return { index, title: 'Sunshine expected now', text: 'Until ' + clock(next.end) }
    }
    const when = index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : dateText(day.date)
    return { index, title: 'Next expected sunshine', text: when + ' · ' + range(next.start, next.end) }
  }
  return { index: 0, title: 'No sunny spells forecast', text: 'See the seven-day outlook' }
}
