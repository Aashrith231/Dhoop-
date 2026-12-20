import { strict as assert } from 'node:assert'
import test from 'node:test'
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime'
import { bestDrying, clock, dailyPlan, range } from '../src/plan.ts'
import { cities, sampleWeather } from '../src/weather.ts'
import { picks } from '../src/picks.ts'
import { ask } from './ask.ts'

const days = sampleWeather(cities[0], Date.parse('2026-12-21')).days
const context = { days, now: 8, factor: 1.2, fabric: 'Cotton shirt' as const }

test('sunshine replies skip expired windows and follow the forecast into later days', async () => {
  const overcast = structuredClone(days)
  for (const day of overcast.slice(0, 2)) for (const h of day.hours) h.cloud = 100
  const reply = await ask('When will it be sunny?', { ...context, days: overcast, now: 18 })
  assert.equal(reply.link, '#forecast/2')
  const tomorrow = await ask('Kal dhoop kab hogi?', { ...context, days: overcast })
  assert.match(tomorrow.answer, /No sunny spells/)
  assert.equal(tomorrow.link, '#forecast/1')
})

test('driving answer avoids fog and never presents a weather comparison as a safety guarantee', async () => {
  const reply = await ask('When can I drive without fog or snow?', context)
  assert.equal(reply.link, '#forecast/0')
  assert.match(reply.answer, /visibility/i)
  assert.match(reply.answer, /City forecast only/)
  const snow = structuredClone(days)
  for (const h of snow[1].hours) h.code = 73
  const blocked = await ask('Kal gaadi kab chalau?', { ...context, days: snow })
  assert.match(blocked.answer, /No clear two-hour daylight window.*Snow/)
  assert.equal(blocked.link, '#forecast/1')
})

test('Hinglish laundry requests respect tomorrow, the garment and personal adjustment', async () => {
  const result = await ask('Kal meri hoodie sukh jayegi?', context)
  const dry = bestDrying(days[1], 'Hoodie', 0, context.factor)
  assert.equal(result.source, 'rules')
  assert.equal(result.link, '#laundry/1/Hoodie')
  assert.ok(dry?.reason === 'dry' && result.answer.includes(clock(dry.end)))
  assert.match(result.answer, /Kal/)
})

test('after sunset, distinguish tomorrow morning deadlines from tomorrow drying requests', async () => {
  const ctx = { ...context, now: 21 }
  const urgent = await ask('Will my uniform dry by tomorrow morning?', ctx)
  assert.match(urgent.answer, /overnight/)
  assert.equal(urgent.link, '#laundry/0/School%20uniform')
  const delayed = await ask('Aaj kapde sookh jayenge kya?', ctx)
  assert.equal(delayed.link, '#laundry/1/Cotton%20shirt')
  assert.match(delayed.answer, /Aaj.*Kal/)
})

test('the answer uses the same activity forecast as the planner and never offers a past time', async () => {
  const slot = dailyPlan(days[1], [1], context.fabric)[0]
  const reply = await ask('When should I bathe?', { ...context, now: 21 })
  assert.ok(reply.answer.includes(range(slot.start!, slot.end!)))
  assert.equal(reply.link, '#forecast/1')
})

test('cosy suggestions respect multi-filter requests, unrelated questions get guidance', async () => {
  const reply = await ask('A quick Hindi movie night with vegan food?', context)
  const pairing = picks.find((p) => reply.link === '#cosy/' + p.id)
  assert.ok(pairing?.quick && pairing.vegan && pairing.movie.language === 'Hindi')
  assert.ok(
    reply.answer.includes(pairing.movie.name) && reply.answer.includes(pairing.food.name.toLowerCase()),
  )
  assert.equal((await ask('Do you know how to drive?', context)).link, '')
  await assert.rejects(ask('x'.repeat(241), context), RangeError)
})

test('Bedrock is opt-in, only receives the question and cannot supply forecast times or links', async (t) => {
  const original = process.env.DHOOP_MODEL_ID
  process.env.DHOOP_MODEL_ID = 'test-model'
  t.after(() => {
    if (original === undefined) delete process.env.DHOOP_MODEL_ID
    else process.env.DHOOP_MODEL_ID = original
  })
  const question = 'Maybe a little stroll?'
  let response = '{"topic":"walk","day":0,"fabric":null,"answer":"at 2 am","link":"https://bad.invalid"}'
  const requests: unknown[] = []
  t.mock.method(
    BedrockRuntimeClient.prototype,
    'send',
    async (command: { input: { messages: unknown } }) => {
      requests.push(command.input.messages)
      return { output: { message: { content: [{ text: response }] } } }
    },
  )
  await ask(question, context)
  assert.equal(requests.length, 0)
  const reply = await ask(question, context, true)
  assert.deepEqual(requests, [[{ role: 'user', content: [{ text: question.toLowerCase() }] }]])
  assert.equal(reply.source, 'bedrock')
  assert.equal(reply.link, '#forecast/0')
  assert.doesNotMatch(reply.answer, /at 2 am/)
  response = '{"topic":"laundry","day":0,"fabric":"__proto__"}'
  assert.equal((await ask(question, context, true)).source, 'rules')
  response = 'unstructured text'
  assert.equal((await ask(question, context, true)).source, 'rules')
})
