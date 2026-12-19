// Run after SAM build with DynamoDB Local on port 8111. Only the clock and
// upstream weather are fixtures. Never use the cloud handler or scan other rows.
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import test from 'node:test'
import { DynamoDBClient, DeleteItemCommand } from '@aws-sdk/client-dynamodb'
import sam from '../.aws-sam/build/Planner/planner.cjs'
import recording from './delhi-2026-12-19.json' with { type: 'json' }
import { closestDryStart } from '../src/plan.ts'

const at = Date.parse(recording.recordedAt)
const hourly = {
  ...recording.hourly,
  time: Array.from({ length: 168 }, (_, i) =>
    new Date(Date.UTC(2026, 11, 19, i)).toISOString().slice(0, 16),
  ),
}

test('offline SAM replay with DynamoDB Local persists a damp report across handler restarts', async (t) => {
  t.mock.method(Date, 'now', () => at)
  t.mock.method(globalThis, 'fetch', async (url) => {
    const provider = new URL(url)
    assert.equal(provider.origin, 'https://api.open-meteo.com')
    assert.equal(provider.searchParams.get('latitude'), '28.61')
    assert.equal(provider.searchParams.get('longitude'), '77.21')
    return Response.json({ hourly })
  })
  const key = randomBytes(32).toString('hex')
  const id = createHash('sha256').update(key).digest('hex')
  const context = {
    city: { name: 'New Delhi', state: 'Delhi', lat: 28.614, lon: 77.209 },
    fabric: 'School uniform',
  }
  async function request(action, fields = {}, expected = 200) {
    // Every call starts with a fresh SDK client. Only DynamoDB holds the profile.
    const result = await sam.localBackend(true).request({
      headers: { authorization: 'Bearer ' + key },
      body: JSON.stringify({ ...context, action, ...fields }),
    })
    assert.equal(result.statusCode, expected, action + ' returned ' + result.statusCode)
    return JSON.parse(result.body)
  }
  const before = await request('plan')
  assert.equal(before.service.engine, 'SAM build · local')
  assert.equal(before.service.storage, 'DynamoDB Local', 'Start DynamoDB Local on 127.0.0.1:8111')
  assert.deepEqual(before.personal, { count: 0, factor: 1 })
  const sunday = before.planner.plans[1]
  assert.equal(sunday.best.start, 10.25)
  assert.equal(sunday.best.end, 14)
  assert.equal(sunday.starts[13].reason, 'sunset')
  const alternative = closestDryStart(sunday.starts, 13, 0)
  assert.equal(alternative?.start, 12.5)
  assert.equal(alternative.end, 16.75)
  t.diagnostic('Delhi recording. The uniform misses sunset at 1 pm. At 12:30 pm it may dry by 4:45 pm.')
  const trial = await request('simulate', { date: '2026-12-20', start: 9, fabric: 'Hoodie' })
  assert.equal(trial.before.reason, 'dry')
  assert.equal(trial.before.end, 16.25)
  assert.equal(trial.after.reason, 'rain')
  assert.equal(trial.after.end, 12)
  t.after(async () => {
    const db = new DynamoDBClient({
      endpoint: 'http://127.0.0.1:8111',
      region: 'ap-south-1',
      credentials: { accessKeyId: 'LocalDhoop', secretAccessKey: 'local-only' },
    })
    try {
      await db.send(new DeleteItemCommand({ TableName: 'DhoopLocal', Key: { id: { S: id } } }))
    } finally {
      db.destroy()
    }
  })
  await request('watch', { date: '2026-12-19', start: 9 })
  const { watch } = (await request('plan')).personal
  assert.equal(watch.expected, 13.5)
  const report = { watchId: watch.id, outcome: 'damp' }
  await request('feedback', report)
  await request('feedback', report, 400)
  const after = await request('plan')
  assert.deepEqual(after.personal, { count: 1, factor: 1.1 })
  const tomorrow = after.planner.plans[1]
  assert.deepEqual(tomorrow.baseline[9], sunday.starts[9])
  assert.equal(tomorrow.baseline[9].end, 13.5)
  assert.equal(tomorrow.starts[9].reason, 'dry')
  assert.equal(tomorrow.starts[9].end, 13.75)
  t.diagnostic('DynamoDB Local. One test report moves the 9 am uniform estimate from 1:30 to 1:45 pm.')
  await request('reset')
  assert.deepEqual((await request('plan')).personal, before.personal)
})
