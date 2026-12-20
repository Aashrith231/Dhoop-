import type { Day, Hour } from './weather.ts'

// These are conservative comparison filters for a city forecast, not road-safety limits.
const snow = (h: Hour) => (h.code >= 71 && h.code <= 77) || h.code === 85 || h.code === 86
const freezing = (h: Hour) => [48, 56, 57, 66, 67].includes(h.code)
const fog = (h: Hour) => h.code === 45 || h.code === 48
const readable = (h: Hour) =>
  [h.code, h.visibility, h.temp, h.rain, h.wind].every(Number.isFinite) && h.visibility >= 0

function usable(h: Hour) {
  return (
    readable(h) &&
    [0, 1, 2, 3].includes(h.code) &&
    h.visibility >= 5 &&
    h.temp > 2 &&
    h.rain < 40 &&
    h.wind < 40
  )
}

export function visibilityLabel(km: number) {
  if (!Number.isFinite(km) || km < 0) return 'Unknown'
  if (km < 1) return Math.floor(km * 1000) + ' m'
  return Math.floor(km * 10) / 10 + ' km'
}

type Window = { start: number; end: number; visibility: number }
type Outlook = { slot?: Window; reason: string }

export function drivingWindow(days: Day[], index: number, now: number): Outlook {
  const day = days[index]
  const start = Math.ceil(Math.max(index === 0 ? now : 0, day.sunrise))
  const remaining = day.hours.filter((h) => h.time >= start && h.time + 1 <= day.sunset)
  const hours = day.hours.filter((h) => h.time >= (index === 0 ? Math.floor(now) : 0))
  const recent = [...(days[index - 1]?.hours ?? []), ...day.hours]
  const offset = recent.length - day.hours.length
  let slot: Window | undefined
  let ice = false
  for (const h of remaining) {
    if (h.time + 2 > day.sunset) break
    const next = day.hours[h.time + 1]
    if (!next || next.time !== h.time + 1) continue
    // A break in snowfall doesn't imply a clear road. Look back through the available forecast.
    const prior = recent.slice(Math.max(0, offset + h.time - 24), offset + h.time)
    if (prior.some((p) => snow(p) || freezing(p))) {
      ice = true
      continue
    }
    if (!usable(h) || !usable(next)) continue
    const visibility = Math.min(h.visibility, next.visibility)
    if (!slot || visibility > slot.visibility) {
      slot = { start: h.time, end: h.time + 2, visibility }
    }
  }
  if (slot) {
    const earlierFog = hours.some((h) => h.time < slot.start && (fog(h) || h.visibility < 1))
    return {
      slot,
      reason: earlierFog
        ? 'Fog or low visibility is forecast earlier. This window looks clearer.'
        : 'No fog or snowfall forecast during this window.',
    }
  }
  let reason = 'No two clear daylight hours in a row.'
  if (hours.some(snow)) reason = 'Snow is forecast. Check road closures before travelling.'
  else if (hours.some(freezing) || ice) reason = 'Snow or freezing conditions may leave ice on the road.'
  else if (remaining.length < 2) reason = 'Fewer than two full daylight hours remain.'
  else if (remaining.some((h) => !readable(h))) reason = 'Some forecast readings are missing.'
  else if (remaining.some(fog)) reason = 'Fog limits the available daylight hours.'
  else if (remaining.some((h) => h.visibility < 5)) reason = 'Visibility drops below 5 km.'
  else if (remaining.some((h) => h.temp <= 2)) reason = 'Temperatures are close to freezing.'
  else if (remaining.some((h) => h.wind >= 40)) reason = 'Strong winds are forecast.'
  else if (remaining.some((h) => h.code >= 51 || h.rain >= 40)) reason = 'Precipitation is possible.'
  return { reason }
}
