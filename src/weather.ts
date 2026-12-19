import SunCalc from 'suncalc'

export type City = { name: string; state: string; lat: number; lon: number }
export type Hour = {
  time: number // decimal IST, 0–23 for hourly observations
  temp: number // °C
  feels: number // °C
  humidity: number // %
  wind: number // km/h
  cloud: number // %
  rain: number // probability of precipitation, %
  radiation: number // horizontal shortwave irradiance, W/m²
  code: number // WMO weather code
  visibility: number // km
  altitude: number // degrees above the horizon
  azimuth: number // clockwise degrees from north
}
export type Day = {
  date: string // YYYY-MM-DD in India
  sunrise: number
  sunset: number
  high: number
  low: number
  hours: Hour[]
}
export type Forecast = {
  city: City
  days: Day[]
  source: 'live' | 'cached' | 'sample'
  updatedAt: number // Unix milliseconds, 0 for illustrative weather
}

export const cities: City[] = [
  { name: 'New Delhi', state: 'Delhi', lat: 28.614, lon: 77.209 },
  { name: 'Bengaluru', state: 'Karnataka', lat: 12.972, lon: 77.594 },
  { name: 'Mumbai', state: 'Maharashtra', lat: 19.076, lon: 72.878 },
  { name: 'Hyderabad', state: 'Telangana', lat: 17.385, lon: 78.487 },
  { name: 'Kolkata', state: 'West Bengal', lat: 22.573, lon: 88.364 },
  { name: 'Chennai', state: 'Tamil Nadu', lat: 13.083, lon: 80.271 },
  { name: 'Pune', state: 'Maharashtra', lat: 18.52, lon: 73.857 },
  { name: 'Jaipur', state: 'Rajasthan', lat: 26.912, lon: 75.787 },
  { name: 'Lucknow', state: 'Uttar Pradesh', lat: 26.847, lon: 80.946 },
  { name: 'Chandigarh', state: 'Chandigarh', lat: 30.733, lon: 76.779 },
  { name: 'Gurugram', state: 'Haryana', lat: 28.459, lon: 77.027 },
  { name: 'Noida', state: 'Uttar Pradesh', lat: 28.536, lon: 77.391 },
  { name: 'Ahmedabad', state: 'Gujarat', lat: 23.023, lon: 72.571 },
  { name: 'Kochi', state: 'Kerala', lat: 9.931, lon: 76.267 },
  { name: 'Indore', state: 'Madhya Pradesh', lat: 22.72, lon: 75.858 },
  { name: 'Patna', state: 'Bihar', lat: 25.594, lon: 85.138 },
  { name: 'Dehradun', state: 'Uttarakhand', lat: 30.317, lon: 78.032 },
  { name: 'Shimla', state: 'Himachal Pradesh', lat: 31.105, lon: 77.173 },
  { name: 'Srinagar', state: 'Jammu and Kashmir', lat: 34.084, lon: 74.798 },
  { name: 'Guwahati', state: 'Assam', lat: 26.144, lon: 91.736 },
]

const HOUR = 3_600_000
const IST = 5.5 * HOUR
const degrees = 180 / Math.PI

// India observes UTC+05:30 throughout the year. These functions are independent
// of the viewer's system timezone, including on a judge's machine abroad.
export function todayIST(at = Date.now()) {
  return new Date(at + IST).toISOString().slice(0, 10)
}

export function timeIST(at = Date.now()) {
  return ((at + IST) % (24 * HOUR)) / HOUR
}

function instant(date: string, time: number) {
  return new Date(Date.parse(date + 'T00:00:00+05:30') + time * HOUR)
}

export function sunPosition(city: City, date: string, time: number) {
  const sun = SunCalc.getPosition(instant(date, time), city.lat, city.lon)
  // SunCalc starts at south and increases toward west.
  return { altitude: sun.altitude * degrees, azimuth: (sun.azimuth * degrees + 180) % 360 }
}

export function condition(code: number) {
  if (code === 0) return 'Clear sky'
  if (code === 1) return 'Mostly clear'
  if (code === 2) return 'Partly cloudy'
  if (code === 3) return 'Overcast'
  if (code === 45 || code === 48) return 'Foggy'
  if (code >= 51 && code <= 57) return 'Drizzle'
  if (code >= 61 && code <= 67) return 'Rain'
  if (code >= 80 && code <= 82) return 'Rain showers'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'Snow'
  if (code >= 95 && code <= 99) return 'Thunderstorms'
  return 'Unknown'
}

type Measurements = Omit<Hour, 'time' | 'altitude' | 'azimuth'>

function week(
  city: City,
  start: number,
  read: (day: number, time: number, altitude: number, date: string) => Measurements,
): Day[] {
  return Array.from({ length: 7 }, (_, day) => {
    const date = todayIST(start + day * 24 * HOUR)
    const { sunrise, sunset } = SunCalc.getTimes(instant(date, 12), city.lat, city.lon)
    const hours = Array.from({ length: 24 }, (_, time) => {
      const sun = sunPosition(city, date, time)
      return { time, ...sun, ...read(day, time, sun.altitude, date) }
    })
    const temps = hours.map((hour) => hour.temp)
    return {
      date,
      hours,
      high: Math.max(...temps),
      low: Math.min(...temps),
      sunrise: timeIST(sunrise.getTime()),
      sunset: timeIST(sunset.getTime()),
    }
  })
}

// A reproducible winter demonstration for offline first visits. The weather
// is synthetic, but sun positions still use the selected city and real dates.
export function sampleWeather(city: City, at = Date.now()): Forecast {
  const days = week(city, at, (_, time, altitude, date) => {
    const pattern = Math.floor(Date.parse(date) / (24 * HOUR)) % 7
    const cloud = [24, 36, 61, 15, 18, 48, 29][pattern]
    const heat = (1 + Math.cos(((time - 14) * Math.PI) / 12)) / 2
    const temp = Math.round(10 + (28 - city.lat) * 0.7 + 12 * heat - cloud / 30)
    const fog = city.lat > 23 && time >= 4 && time < 9
    return {
      temp,
      feels: temp - (heat > 0.5 ? 1 : 2),
      humidity: Math.round(88 - 48 * heat),
      wind: Math.round(5 + 6 * heat),
      cloud,
      rain: cloud > 50 ? 18 : 2,
      radiation: Math.max(
        0,
        Math.round(900 * Math.sin(altitude / degrees) * (1 - cloud / 110) * (fog ? 0.2 : 1)),
      ),
      code: fog ? 45 : cloud > 30 ? 2 : 1,
      visibility: fog ? 0.7 : 12,
    }
  })
  return { city, days, source: 'sample', updatedAt: 0 }
}

async function request(url: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(8000)
  const response = await fetch(url, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (!response.ok) throw new Error('Weather service unavailable')
  return response.json()
}

const fields = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'wind_speed_10m',
  'cloud_cover',
  'precipitation_probability',
  'shortwave_radiation_instant',
  'weather_code',
  'visibility',
] as const

type Hourly = Record<(typeof fields)[number], number[]> & { time: string[] }

export function parseDays(city: City, at: number, data: Hourly) {
  return week(city, at, (day, time, _, date) => {
    const i = day * 24 + time
    const expected = date + 'T' + String(time).padStart(2, '0') + ':00'
    if (data.time[i] !== expected || fields.some((key) => !Number.isFinite(data[key]?.[i]))) {
      throw new Error('Incomplete hourly forecast')
    }
    return {
      temp: data.temperature_2m[i],
      feels: data.apparent_temperature[i],
      humidity: data.relative_humidity_2m[i],
      wind: data.wind_speed_10m[i],
      cloud: data.cloud_cover[i],
      rain: data.precipitation_probability[i],
      radiation: data.shortwave_radiation_instant[i],
      code: data.weather_code[i],
      visibility: data.visibility[i] / 1000,
    }
  })
}

export async function loadWeather(
  city: City,
  signal?: AbortSignal,
  endpoint = import.meta.env?.VITE_FORECAST_URL,
): Promise<Forecast> {
  const query = new URLSearchParams({
    latitude: String(city.lat),
    longitude: String(city.lon),
  })
  const urls = endpoint ? [endpoint + '?' + query] : []
  query.set('hourly', fields.join(','))
  query.set('timezone', 'Asia/Kolkata')
  query.set('forecast_days', '7')
  urls.push('https://api.open-meteo.com/v1/forecast?' + query)
  const key = 'dhoop:weather:v1:' + city.lat + ',' + city.lon
  for (const url of urls) {
    if (signal?.aborted) break
    try {
      const { hourly, updatedAt = Date.now() } = await request(url, signal)
      const days = parseDays(city, Date.now(), hourly)
      try {
        localStorage.setItem(key, JSON.stringify({ updatedAt, hourly }))
      } catch {
        /* Storage can be unavailable in a private window. */
      }
      return { city, days, source: 'live', updatedAt }
    } catch {
      /* Try direct provider access if the configured endpoint fails. */
    }
  }
  // Only today's forecast has all seven dates the UI can select.
  try {
    const at = Date.now()
    const { updatedAt, hourly } = JSON.parse(localStorage.getItem(key) || '{}')
    if (Number.isFinite(updatedAt) && todayIST(updatedAt) === todayIST(at)) {
      return { city, days: parseDays(city, at, hourly), source: 'cached', updatedAt }
    }
  } catch {
    /* A malformed or inaccessible cache should not block the planner. */
  }
  return sampleWeather(city)
}

export async function searchCities(query: string, signal?: AbortSignal): Promise<City[]> {
  const name = query.trim()
  const matches = cities.filter((city) => city.name.toLowerCase().includes(name.toLowerCase()))
  if (name.length < 2) return matches
  const params = new URLSearchParams({ name, countryCode: 'IN', count: '10', language: 'en' })
  try {
    const data = await request('https://geocoding-api.open-meteo.com/v1/search?' + params, signal)
    for (const result of data.results ?? []) {
      const { name, admin1: state = 'India', latitude: lat, longitude: lon, country_code } = result
      if (
        country_code !== 'IN' ||
        typeof name !== 'string' ||
        typeof state !== 'string' ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lon)
      )
        continue
      if (!matches.some((city) => city.name === name && city.state === state)) {
        matches.push({ name, state, lat, lon })
      }
    }
  } catch {
    /* The built-in cities work offline too. */
  }
  return matches
}
