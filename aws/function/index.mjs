const fields = [
  'temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'wind_speed_10m',
  'cloud_cover', 'precipitation_probability', 'shortwave_radiation_instant', 'weather_code', 'visibility',
]

// Share recent forecasts between requests on the same warm Lambda instance.
const cache = new Map()
const istDate = ms => new Date(ms + 19_800_000).toISOString().slice(0, 10)
const json = (statusCode, data) => ({
  statusCode, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data),
})

export async function handler(event) {
  const params = event.queryStringParameters ?? {}
  const lat = Number(params.latitude)
  const lon = Number(params.longitude)
  // Dhoop uses India Standard Time. Limit upstream requests to this region.
  if (!(lat >= 6 && lat <= 38 && lon >= 68 && lon <= 98)) {
    return json(400, { error: 'Expected latitude and longitude in India.' })
  }
  const query = new URLSearchParams({
    latitude: lat.toFixed(2), longitude: lon.toFixed(2),
    hourly: fields.join(','), timezone: 'Asia/Kolkata', forecast_days: '7',
  })
  const key = query.toString()
  const now = Date.now()
  const cached = cache.get(key)
  if (cached && now - cached.updatedAt < 900_000 && istDate(cached.updatedAt) === istDate(now)) {
    return json(200, cached)
  }
  try {
    const response = await fetch('https://api.open-meteo.com/v1/forecast?' + key, {
      signal: AbortSignal.timeout(5500),
    })
    if (!response.ok) throw new Error()
    const { hourly } = await response.json()
    if (hourly.time?.[0] !== istDate(now) + 'T00:00' || hourly.time.length !== 168
      || fields.some(field => hourly[field]?.length !== 168 || !hourly[field].every(Number.isFinite))) {
      throw new Error()
    }
    const forecast = { hourly, updatedAt: now }
    if (cache.size >= 100) cache.delete(cache.keys().next().value)
    cache.set(key, forecast)
    return json(200, forecast)
  } catch {
    return json(502, { error: 'Forecast temporarily unavailable.' })
  }
}
