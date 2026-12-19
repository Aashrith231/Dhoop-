import { createHash, randomUUID } from 'node:crypto'
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb'
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { handler as getForecast } from './function/index.mjs'
import { ask } from './ask.ts'
import { clothes, estimate } from '../src/plan.ts'
import { compute, type Service, type Command, type Context, type Watch } from '../src/planning.ts'
import { parseDays, timeIST, todayIST, type Forecast, type City } from '../src/weather.ts'
import { empty, dynamo, type Store } from './storage.ts'
import { difference, monitor, observe } from './monitor.ts'

class Invalid extends Error {}
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Invalid(message)
}
export async function weather(city: City): Promise<Forecast> {
  const reply = await getForecast({ queryStringParameters: { latitude: city.lat, longitude: city.lon } })
  if (reply.statusCode !== 200) throw new Error('Forecast unavailable')
  const { hourly, updatedAt } = JSON.parse(reply.body)
  return { city, days: parseDays(city, Date.now(), hourly), updatedAt, source: 'live' }
}
type Event = { body?: string; isBase64Encoded?: boolean; headers?: Record<string, string> }
function response(statusCode: number, data: unknown) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(data),
  }
}

export function createApi(store: Store, local: boolean, forecastFor = weather) {
  return async (event: Event) => {
    try {
      const auth = event.headers?.authorization ?? event.headers?.Authorization
      check(auth && /^Bearer [a-f0-9]{64}$/.test(auth), 'Missing browser key.')
      const id = createHash('sha256').update(auth.slice(7)).digest('hex')
      check(event.body && event.body.length < 4000 && !event.isBase64Encoded, 'Invalid request.')
      const input: Command & Context = JSON.parse(event.body)
      check(input && typeof input === 'object', 'Invalid request.')
      const { city, fabric, action } = input
      check(
        city &&
          typeof city.name === 'string' &&
          city.name.length <= 120 &&
          typeof city.state === 'string' &&
          city.state.length <= 120 &&
          Number.isFinite(city.lat) &&
          Number.isFinite(city.lon) &&
          city.lat >= 6 &&
          city.lat <= 38 &&
          city.lon >= 68 &&
          city.lon <= 98,
        'Choose an Indian city.',
      )
      check(typeof fabric === 'string' && Object.hasOwn(clothes, fabric), 'Unknown fabric.')
      check(
        ['plan', 'watch', 'cancel', 'feedback', 'reset', 'ask', 'simulate'].includes(action),
        'Unknown request.',
      )
      const isOwner = !local && process.env.DHOOP_OWNER === id
      const service: Service = {
        engine: local ? 'Local handler' : 'Lambda',
        storage: local ? 'DynamoDB Local' : 'DynamoDB',
        modelEnabled: isOwner && !!process.env.DHOOP_MODEL_ID,
        emailEnabled: isOwner && !!process.env.DHOOP_TOPIC,
        ownerKey: id,
      }
      let profile = empty(id)
      try {
        profile = (await store.get(id)) ?? profile
      } catch {
        service.storage = 'Unavailable'
        if (!['ask', 'plan', 'simulate'].includes(action))
          return response(503, { error: 'Storage unavailable. Please try again.' })
      }
      const at = Date.now(),
        now = timeIST(at)
      const mutating = ['watch', 'cancel', 'feedback', 'reset'].includes(action)
      if (action === 'reset') profile = { ...empty(id), version: profile.version }
      if (action === 'cancel' || action === 'feedback') {
        const watch = profile.watch
        check(watch && watch.id === input.watchId, 'This plan has changed. Refresh and retry.')
        if (action === 'cancel') delete profile.watch
        else {
          check(['early', 'on-time', 'damp'].includes(input.outcome), 'Select a drying outcome.')
          check(
            watch.date < todayIST(at) || (watch.date === todayIST(at) && now >= watch.start),
            'Wait until the scheduled start.',
          )
          observe(profile, input.outcome)
        }
      }
      if (mutating && action !== 'watch') {
        await store.save(profile)
        return response(200, { ok: true })
      }
      const forecast = await forecastFor(city)
      if (action === 'ask') {
        check(
          typeof input.question === 'string' && input.question.trim() && input.question.length <= 240,
          'Ask a short question.',
        )
        return response(
          200,
          await ask(
            input.question,
            { days: forecast.days, now, fabric, factor: profile.factor },
            service.modelEnabled && input.allowModel === true,
          ),
        )
      }
      if (action === 'watch' || action === 'simulate') {
        const day = forecast.days.slice(0, 2).find((d) => d.date === input.date)
        check(
          day &&
            Number.isFinite(input.start) &&
            Number.isInteger(input.start * 4) &&
            input.start >= day.sunrise &&
            input.start < day.sunset,
          'Choose a daytime start today or tomorrow.',
        )
        const current = estimate(day, fabric, input.start, profile.factor)
        check(current.reason === 'dry', 'Choose a window with enough drying time.')
        if (action === 'simulate') {
          const rainAt = Math.floor((current.start + current.end) / 2)
          const shower = {
            ...day,
            hours: day.hours.map((h) => (h.time === rainAt ? { ...h, rain: 95 } : h)),
          }
          const after = estimate(shower, fabric, input.start, profile.factor)
          return response(200, { before: current, after, rainAt, change: difference(current, after) })
        }
        check(!profile.watch, 'Finish or cancel the tracked load first.')
        check(!input.email || service.emailEnabled, 'Email alerts are unavailable.')
        profile.watch = {
          id: randomUUID(),
          city: { lat: city.lat, lon: city.lon, name: city.name, state: city.state },
          fabric,
          date: day.date,
          start: input.start,
          expected: current.end,
          current,
          checkedAt: at,
          email: input.email === true,
        }
        await store.save(profile)
        return response(200, { ok: true })
      }
      const { history, factor, watch } = profile
      const personal = { count: history.length, factor, watch }
      return response(200, {
        forecast,
        personal,
        service,
        planner: compute(forecast, fabric, now, factor),
      })
    } catch (e) {
      if (e instanceof Invalid || e instanceof SyntaxError)
        return response(400, { error: e instanceof Invalid ? e.message : 'Invalid input.' })
      if (e instanceof ConditionalCheckFailedException)
        return response(409, { error: 'Plan changed in another tab. Refresh and retry.' })
      return response(503, { error: 'The planning service could not refresh. Please try again.' })
    }
  }
}

// Local development always supplies a loopback-only DynamoDB client, with no cloud sends.
export function localBackend(sam = false) {
  const store = dynamo(true)
  const run = createApi(store, true)
  return {
    async request(event: Event) {
      const out = await run(event)
      if (sam && out.statusCode === 200) {
        const data = JSON.parse(out.body)
        if (data.service) {
          data.service.engine = 'SAM build · local'
          out.body = JSON.stringify(data)
        }
      }
      return out
    },
    tick: () => monitor(store, weather, async () => {}),
  }
}
let cloud: Store
export async function handler(event: Event) {
  cloud ??= dynamo(false)
  return createApi(cloud, false)(event)
}
export async function scheduled() {
  cloud ??= dynamo(false)
  const stats = await monitor(cloud, weather, async (id: string, w: Watch) => {
    if (process.env.DHOOP_OWNER !== id || !process.env.DHOOP_TOPIC) return
    await new SNSClient({}).send(
      new PublishCommand({
        TopicArn: process.env.DHOOP_TOPIC,
        Subject: 'Dhoop laundry update',
        Message: w.fabric + ' · ' + w.date + ' (IST). ' + w.change + ' Check the laundry plan in Dhoop.',
      }),
    )
  })
  console.info('Dhoop recheck', stats)
  return stats
}
