import test from 'node:test'
import assert from 'node:assert/strict'
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime'
import { createApi } from './planner.ts'
import { adjust, monitor } from './monitor.ts'
import { type Store, type Profile } from './storage.ts'
import { cities, sampleWeather } from '../src/weather.ts'
import { type Bundle } from '../src/planning.ts'

const context = { city: cities[0], fabric: 'Cotton shirt' }
const at = Date.parse('2026-12-21T14:00:00+05:30')
const forecast = {
  ...sampleWeather(context.city, at),
  source: 'live' as const,
}
const day = forecast.days[0]
const auth = 'Bearer ' + 'a'.repeat(64)
function fixture(local = true) {
  const rows = new Map<string, Profile>()
  const store: Store = {
    get: async (id) => structuredClone(rows.get(id)),
    save: async (p) => {
      rows.set(p.id, structuredClone(p))
    },
    async *active() {
      for (const row of rows.values()) if (row.watch) yield structuredClone(row)
    },
  }
  const handler = createApi(store, local, async () => forecast)
  const send = (cmd: object, authorization = auth) =>
    handler({
      headers: { authorization },
      body: JSON.stringify({ ...context, ...cmd }),
    })
  const plan = async (key?: string): Promise<Bundle> =>
    JSON.parse((await send({ action: 'plan' }, key)).body)
  return { store, send, plan }
}

test('only the configured cloud owner can opt into Bedrock, even with a direct API request', async (t) => {
  const { DHOOP_OWNER, DHOOP_MODEL_ID } = process.env
  t.after(() => {
    for (const [key, value] of Object.entries({
      DHOOP_OWNER,
      DHOOP_MODEL_ID,
    })) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  const invoke = t.mock.method(BedrockRuntimeClient.prototype, 'send', async () => ({
    output: {
      message: {
        content: [{ text: '{"topic":"sun","day":1,"fabric":null}' }],
      },
    },
  }))
  const { send, plan } = fixture(false)
  const request = {
    action: 'ask',
    question: 'Sun tomorrow?',
    allowModel: true,
  }
  const visitor = 'Bearer ' + 'b'.repeat(64)
  process.env.DHOOP_MODEL_ID = 'test-model'
  delete process.env.DHOOP_OWNER
  const unconfigured = await plan()
  assert.equal(unconfigured.service.modelEnabled, false)
  await send(request)
  process.env.DHOOP_OWNER = unconfigured.service.ownerKey
  assert.equal((await plan(visitor)).service.modelEnabled, false)
  assert.equal(JSON.parse((await send(request, visitor)).body).source, 'rules')
  assert.equal((await fixture().plan()).service.modelEnabled, false)
  await fixture().send(request)
  assert.equal((await plan()).service.modelEnabled, true)
  await send({ ...request, allowModel: false })
  assert.equal(invoke.mock.callCount(), 0)
  assert.equal(JSON.parse((await send(request)).body).source, 'bedrock')
  assert.equal(invoke.mock.callCount(), 1)
})

test('guard device keys, locations, unsupported actions, ids and out-of-day starts', async (t) => {
  t.mock.method(Date, 'now', () => at)
  const { send } = fixture()
  assert.equal((await send({ action: 'plan' }, '')).statusCode, 400)
  for (const input of [
    { action: 'plan', fabric: '__proto__' },
    { action: 'plan', city: { lat: Infinity } },
    { action: 'cancel', watchId: 'other' },
    { action: 'watch', date: day.date, start: 5 },
    { action: 'watch', date: day.date, start: 10, email: true },
    { action: 'eval' },
  ]) {
    assert.equal((await send(input)).statusCode, 400)
  }
})
test('feedback affects a future estimate only for that browser, once per load, and can be cleared', async (t) => {
  t.mock.method(Date, 'now', () => at)
  const { send, plan } = fixture()
  const first = await plan()
  assert.equal(first.personal.factor, 1)
  assert.equal((await send({ action: 'watch', date: day.date, start: 10 })).statusCode, 200)
  const tracked = await plan()
  assert.equal(tracked.personal.watch?.expected, first.planner.plans[0].starts[10].end)
  assert.equal((await plan('Bearer ' + 'b'.repeat(64))).personal.watch, undefined)
  const feedback = {
    action: 'feedback',
    watchId: tracked.personal.watch!.id,
    outcome: 'damp',
  }
  assert.equal((await send(feedback)).statusCode, 200)
  assert.equal((await send(feedback)).statusCode, 400)
  const after = await plan()
  assert.equal(after.personal.factor, 1.1)
  assert.equal(after.personal.count, 1)
  assert.deepEqual(after.planner.plans[1].baseline[10], first.planner.plans[1].starts[10])
  assert.ok(after.planner.plans[1].starts[10].end > first.planner.plans[1].starts[10].end)
  await send({ action: 'reset' })
  assert.deepEqual((await plan()).personal, { count: 0, factor: 1 })
  assert.equal(adjust(1.3, 'damp'), 1.35)
  assert.equal(adjust(0.8, 'early'), 0.75)
  assert.equal(adjust(1.1, 'on-time'), 1.1)
})
test('simulation is read-only, scheduled rechecks persist and notify only for a changed result', async (t) => {
  t.mock.method(Date, 'now', () => at)
  const { store, send, plan } = fixture()
  const request = { date: forecast.days[1].date, start: 10 }
  await send({ action: 'watch', ...request })
  const active = (await plan()).personal.watch!
  assert.ok(active)
  assert.equal(
    (await send({ action: 'feedback', watchId: active.id, outcome: 'early' })).statusCode,
    400,
  )
  const demo = JSON.parse((await send({ action: 'simulate', ...request })).body)
  assert.equal(demo.after.reason, 'rain')
  assert.deepEqual((await plan()).personal.watch, active)
  const changed = structuredClone(forecast)
  changed.days[1].hours[11].rain = 90
  const notices: string[] = []
  for await (const profile of store.active()) {
    profile.watch!.email = true
    await store.save(profile)
  }
  const check = () =>
    monitor(
      store,
      async () => changed,
      async (id, w) => {
        notices.push(w.change!)
      },
    )
  assert.deepEqual(await check(), { changed: 1, checked: 1, failed: 0 })
  assert.equal((await plan()).personal.watch?.current.reason, 'rain')
  const first = (await plan()).personal.watch!
  assert.equal(first.checks, 1)
  assert.ok(first.backup && first.backup.end > first.backup.start)
  assert.equal(first.start, request.start)
  assert.equal((await check()).changed, 0)
  assert.equal(notices.length, 1)
  assert.match(notices[0], /rain risk/)
  await monitor(
    store,
    async () => forecast,
    async () => {},
  )
  const cleared = (await plan()).personal.watch!
  assert.equal(cleared.checks, 3)
  assert.equal(cleared.backup, undefined)
  await send({ action: 'cancel', watchId: active.id })
  assert.equal((await check()).checked, 0)
})
test('storage failure preserves planning and rejects writes', async (t) => {
  t.mock.method(Date, 'now', () => at)
  const { store, send, plan } = fixture()
  store.get = async () => {
    throw Error()
  }
  assert.equal((await plan()).service.storage, 'Unavailable')
  assert.equal((await send({ action: 'watch', date: day.date, start: 10 })).statusCode, 503)
})
