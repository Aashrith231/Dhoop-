import { bestDrying, clock, estimate, type Drying } from '../src/plan.ts'
import { timeIST, todayIST, type City, type Day, type Forecast } from '../src/weather.ts'
import type { Outcome, Watch } from '../src/planning.ts'
import type { Store, Profile } from './storage.ts'

export function adjust(factor: number, outcome: Outcome) {
  // A report changes the drying work by at most 10 percentage points.
  const change = outcome === 'early' ? -0.1 : outcome === 'damp' ? 0.1 : 0
  return Math.round(Math.min(1.35, Math.max(0.75, factor + change)) * 100) / 100
}
function describe(d: Drying) {
  return d.reason === 'dry'
    ? 'dry around ' + clock(d.end)
    : d.reason === 'rain'
      ? 'rain risk from ' + clock(d.end)
      : 'still damp at sunset'
}
export function difference(before: Drying, after: Drying) {
  if (before.reason === after.reason && Math.abs(before.end - after.end) < 0.5) return
  return 'Previously ' + describe(before) + '. Now expect ' + describe(after) + '.'
}
export function recheck(watch: Watch, day: Day, factor: number, at: number): Watch {
  const current = estimate(day, watch.fabric, watch.start, factor)
  const change = difference(watch.current, current)
  return {
    ...watch,
    checkedAt: at,
    checks: (watch.checks ?? 0) + 1,
    backup: undefined,
    ...(change ? { change, current } : {}),
  }
}
export function observe(profile: Profile, outcome: Outcome) {
  const { fabric, start, date, expected } = profile.watch!
  profile.history = [{ fabric, start, date, expected, outcome }, ...profile.history].slice(0, 20)
  profile.factor = adjust(profile.factor, outcome)
  delete profile.watch
}

export async function monitor(
  store: Store,
  weather: (city: City) => Promise<Forecast>,
  notify: (id: string, watch: Watch) => Promise<void>,
  at = Date.now(),
) {
  let changed = 0,
    checked = 0,
    failed = 0
  const date = todayIST(at)
  for await (const p of store.active()) {
    const w = p.watch
    if (!w || w.date < date) continue
    const complete = w.current.reason === 'dry' && timeIST(at) >= Math.max(w.expected, w.current.end)
    if (w.date === date && (complete || timeIST(at) > 20)) continue
    try {
      const forecast = await weather(w.city)
      const day = forecast.days.find((d) => d.date === w.date)
      if (!day || forecast.source !== 'live') continue
      const next = recheck(w, day, p.factor, at)
      // Suggest a new start only if the garment hasn't gone outside yet.
      if (next.current.reason !== 'dry' && (w.date > date || timeIST(at) < w.start)) {
        for (const candidate of forecast.days.filter((d) => d.date >= w.date).slice(0, 2)) {
          const from = candidate.date === date ? timeIST(at) : 0
          const slot = bestDrying(candidate, w.fabric, from, p.factor)
          if (slot?.reason === 'dry') {
            next.backup = {
              date: candidate.date,
              start: slot.start,
              end: slot.end,
            }
            break
          }
        }
      }
      p.watch = next
      await store.save(p)
      checked++
      if (next.current !== w.current) {
        changed++
        if (next.email) await notify(p.id, next)
      }
    } catch {
      failed++
    }
  }
  return { checked, changed, failed }
}
