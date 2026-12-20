import type { Day, Hour } from './weather.ts'

export const clothes = {
  'Cotton shirt': 1.85,
  'School uniform': 2.6,
  Jeans: 3.85,
  Hoodie: 4.4,
  Bedsheet: 2.9,
  Towel: 3.6,
  Blanket: 6.3,
}
export type Fabric = keyof typeof clothes

export function clock(time: number, suffix = true) {
  const m = Math.round(time * 60) % 1440
  return (
    (Math.floor(m / 60) % 12 || 12) +
    ':' +
    String(m % 60).padStart(2, '0') +
    (suffix ? (m < 720 ? ' am' : ' pm') : '')
  )
}
export function range(start: number, end: number) {
  return clock(start, start < 12 !== end < 12) + ' – ' + clock(end)
}
export function dateText(date: string, long = false) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: long ? 'long' : 'short',
    day: 'numeric',
    month: long ? 'long' : 'short',
  })
}
export function duration(time: number) {
  const minutes = Math.round(time * 60)
  return (
    [minutes >= 60 && Math.floor(minutes / 60) + 'h', minutes % 60 && (minutes % 60) + 'm']
      .filter(Boolean)
      .join(' ') || '0m'
  )
}

export function wet(h: Hour) {
  return h.rain >= 40 || h.code >= 51
}
export function sunny(h: Hour) {
  return (
    h.altitude > 0 && h.radiation >= 100 && h.cloud < 65 && h.visibility >= 1 && !wet(h) && h.code < 3
  )
}

export function sunnyWindows(day: Day) {
  const windows: { start: number; end: number }[] = []
  for (const h of day.hours.filter(sunny)) {
    const last = windows.at(-1)
    if (last?.end === h.time) last.end = h.time + 1
    else windows.push({ start: h.time, end: h.time + 1 })
  }
  return windows.map((w) => ({ ...w, end: Math.min(day.sunset, w.end) }))
}

// Relative drying work per hour, for spun laundry. A planning heuristic, not a sensor reading.
export function dryingRate(h: Hour) {
  if (wet(h) || h.altitude <= 0 || h.visibility < 0.5) return 0
  const warmth = Math.max(0, Math.min(1.35, (h.temp + 3) / 25))
  const breeze = 0.72 + Math.min(22, h.wind) / 35
  const evaporation = (1 - Math.min(100, h.humidity) / 100) * warmth * breeze
  return evaporation + Math.min(1, h.radiation / 800) * 0.67
}

export type Drying = { start: number; end: number; progress: number; reason: 'rain' | 'sunset' | 'dry' }

// Use the same quarter-hour estimates as the picker, including household feedback.
export function closestDryStart(starts: Record<string, Drying>, requested: number, from: number) {
  if (requested < from || starts[requested]?.reason === 'dry') return
  const distance = (d: Drying) => Math.abs(d.start - requested)
  return Object.values(starts)
    .filter((d) => d.reason === 'dry' && d.start >= from)
    .sort((a, b) => distance(a) - distance(b) || a.start - b.start)
    .at(0)
}

export function estimate(day: Day, fabric: Fabric, start: number, factor = 1): Drying {
  let work = 0
  const needed = clothes[fabric] * factor
  for (let t = start; t < day.sunset; t += 0.25) {
    const h = day.hours[Math.floor(t)]
    if (wet(h)) return { start, end: t, progress: work / needed, reason: 'rain' }
    const step = Math.min(0.25, day.sunset - t)
    if (t >= day.sunrise) work += dryingRate(h) * step
    if (work >= needed) return { start, end: t + step, progress: 1, reason: 'dry' }
  }
  return { start, end: Math.max(start, day.sunset), progress: work / needed, reason: 'sunset' }
}

// Try successive hang times, including after rain. Prefer prompt starts with useful drying rates.
export function bestDrying(day: Day, fabric: Fabric, from = 0, factor = 1) {
  const first = Math.ceil(Math.max(from, day.sunrise) * 4) / 4
  let best: Drying | undefined
  let top = -Infinity
  for (let t = first; t < day.sunset; t += 0.25) {
    const result = estimate(day, fabric, t, factor)
    const rate = dryingRate(day.hours[Math.floor(t)])
    if (!rate) continue
    const score =
      result.reason === 'dry'
        ? 100 - result.end - (result.end - t) * 0.55 + Math.min(0.75, rate) * 2
        : result.progress
    if (score > top) {
      best = result
      top = score
    }
  }
  return best
}

export const activityNames = [
  'Dry clothes',
  'Take a bath',
  'Soak up the sun',
  'Go for a walk',
  'Air out rooms',
  'Air out blankets',
  'Evening chai',
  'Water plants',
]
export type Activity = {
  id: number
  title: string
  start?: number
  end?: number
  note: string
  why: string
}

export function dailyPlan(
  day: Day,
  selected: number[],
  fabric: Fabric,
  from = 0,
  factor = 1,
): Activity[] {
  const daylight = day.hours.filter((h) => h.time >= day.sunrise && h.time + 1 <= day.sunset)
  const bright = daylight.filter((h) => sunny(h) && h.time + 1 > from)
  const clear = daylight.filter((h) => !wet(h) && h.visibility >= 1)
  const dry = bestDrying(day, fabric, from, factor)
  const pick = (list: Hour[], rate: (h: Hour) => number) =>
    list.slice().sort((a, b) => rate(b) - rate(a))[0]
  const warm = pick(daylight, (h) => h.temp - Math.abs(h.time - 13) * 0.001)
  const peak = pick(
    bright.filter((h) => h.time >= from),
    (h) => h.radiation,
  )
  const sun = pick(bright, (h) => h.radiation - Math.abs(21 - h.feels) * 24)
  const walk = pick(
    clear,
    (h) => -Math.abs(h.feels - 18) - Math.abs(h.time - day.sunset + 1.5) * 1.25 - h.wind * 0.06,
  )
  const air = pick(
    clear,
    (h) => h.temp - h.humidity * 0.25 - Math.abs(10 - h.wind) * 0.25 - Math.abs(h.time - 11),
  )
  const water = pick(clear, (h) => -Math.abs(h.time - 10) - h.radiation / 500)
  const result: Activity[] = []
  function add(id: number, start: number | undefined, span: number, note: string, why: string) {
    result.push({
      id,
      title: activityNames[id],
      start,
      end: start == null ? undefined : start + span,
      note: start == null ? 'No suitable window' : note,
      why,
    })
  }
  add(
    0,
    dry?.start,
    dry ? dry.end - dry.start : 0,
    dry?.reason === 'dry'
      ? fabric + ' · ' + duration(dry.end - dry.start) + ' to dry'
      : 'May need extra drying indoors',
    'The estimate assumes spin-dried laundry on an outdoor line. Humidity, wind, temperature and sunlight all affect drying.',
  )
  add(
    1,
    warm?.time,
    1,
    'Warmest hour · ' + Math.round(warm?.temp) + '°C outside',
    'Around ' +
      Math.round(warm?.temp) +
      '°C outside. Outdoor warmth can make getting out of the shower more comfortable. Your bathroom and water temperatures may differ.',
  )
  add(
    2,
    sun && Math.max(sun.time, from),
    sun ? sun.time + 1 - Math.max(sun.time, from) : 1,
    sun ? 'Sunny · Feels like ' + Math.round(sun.feels) + '°C' : 'Limited sunshine',
    sun
      ? 'The forecast shows ' +
          Math.round(sun.cloud) +
          '% cloud cover and a feels-like temperature of ' +
          Math.round(sun.feels) +
          '°C. Look for a spot that gets direct sun.'
      : 'Direct sunshine looks limited by the clouds, fog or rain.',
  )
  add(
    3,
    walk?.time,
    1,
    walk
      ? 'Feels like ' + Math.round(walk.feels) + '°C · ' + Math.round(walk.wind) + ' km/h wind'
      : 'Poor visibility or rain',
    walk
      ? 'Feels like ' +
          Math.round(walk.feels) +
          '°C with winds around ' +
          Math.round(walk.wind) +
          ' km/h. Check local air quality before heading out.'
      : 'Rain or low visibility may make a walk unpleasant.',
  )
  add(
    4,
    air?.time,
    0.5,
    'Let in some fresh air',
    air
      ? 'About ' + Math.round(air.humidity) + '% outdoor humidity. Check local air quality first.'
      : 'The weather looks damp or foggy during daylight.',
  )
  add(
    5,
    peak?.time,
    1,
    'Give bedding an hour of sunshine',
    'This is a short airing for dry bedding. Use Laundry for a freshly washed blanket.',
  )
  add(
    6,
    Math.round(day.sunset * 4) / 4,
    0.5,
    'A warm cup around sunset',
    'Take a break as the light fades. Try the warm drink in your cosy picks.',
  )
  add(
    7,
    water?.time,
    0.5,
    'A mild start for your plants',
    'Check the soil before watering. Skip this if the soil is still damp.',
  )
  return result.filter((a) => selected.includes(a.id)).sort((a, b) => (a.start ?? 25) - (b.start ?? 25))
}
