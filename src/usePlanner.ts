import { useState, useEffect, useRef } from 'react'
import { timeIST, todayIST, loadWeather, sampleWeather, type City, type Forecast } from './weather'
import { compute, type Bundle, type Command, type Answer, type Simulation } from './planning'
import type { Fabric } from './plan'

const url = import.meta.env.VITE_PLANNER_URL || '/api/planner'
let session = ''
function key() {
  if (!session) {
    try {
      session = localStorage.getItem('dhoop:device') || ''
    } catch {}
    if (!/^[a-f0-9]{64}$/.test(session)) {
      session = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
        n.toString(16).padStart(2, '0'),
      ).join('')
      try {
        localStorage.setItem('dhoop:device', session)
      } catch {}
    }
  }
  return session
}

export function usePlanner(city: City, fabric: Fabric, now: number) {
  const [snapshot, setSnapshot] = useState<{ data: Forecast; result?: Bundle }>(() => ({
    data: sampleWeather(city),
  }))
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 9000)
    return () => clearTimeout(timer)
  }, [message])
  const generation = useRef(0)
  const date = todayIST(now)
  const quarter = Math.floor(timeIST(now) * 4)
  async function send<T>(command: Command, signal?: AbortSignal): Promise<T> {
    const timeout = AbortSignal.timeout(14500)
    const response = await fetch(url, {
      method: 'POST',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { Authorization: 'Bearer ' + key(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...command, city, fabric }),
    })
    const body = await response.json()
    if (!response.ok) throw new Error(body.error || 'Could not reach the planner.')
    return body
  }
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function update() {
      const id = ++generation.current
      setLoading(true)
      let snapshot
      try {
        const result = await send<Bundle>({ action: 'plan' }, signal)
        if (!result.forecast?.days || !result.planner?.plans) throw new Error()
        snapshot = { data: result.forecast, result }
        try {
          localStorage.setItem('dhoop:cached-days', JSON.stringify(result.forecast))
        } catch {
          /* No storage */
        }
      } catch {
        if (signal.aborted) return
        let data = await loadWeather(city, signal)
        if (data.source === 'sample') {
          try {
            const cached: Forecast = JSON.parse(localStorage.getItem('dhoop:cached-days') || 'null')
            if (
              cached?.city.lat === city.lat &&
              cached.city.lon === city.lon &&
              cached.days[0].date === date &&
              cached.days.length === 7
            )
              data = { ...cached, source: 'cached' }
          } catch {
            /* No usable cached forecast */
          }
        }
        snapshot = { data }
      }
      if (signal.aborted || id !== generation.current) return
      setSnapshot(snapshot)
      setLoading(false)
    }
    void update()
    window.addEventListener('online', update)
    return () => {
      controller.abort()
      window.removeEventListener('online', update)
    }
  }, [city, fabric, date, quarter, refresh])

  const same =
    snapshot.data.city.lat === city.lat &&
    snapshot.data.city.lon === city.lon &&
    snapshot.data.days[0].date === date
  const data = same ? snapshot.data : sampleWeather(city)
  const result = same && snapshot.result?.planner.fabric === fabric ? snapshot.result : undefined
  const personal = result?.personal ?? { count: 0, factor: 1 }
  const planner =
    result?.planner ?? compute(data, fabric, timeIST(now), same ? snapshot.result?.personal.factor : 1)
  const service = result?.service

  async function change(command: Command, success: string) {
    setBusy(true)
    setMessage('')
    try {
      await send(command)
      setMessage(success)
      setRefresh((n) => n + 1)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Couldn’t update your plan. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return {
    data,
    planner,
    service,
    personal,
    loading,
    busy,
    message,
    change,
    reload: () => setRefresh((n) => n + 1),
    simulate: (date: string, start: number) => send<Simulation>({ action: 'simulate', date, start }),
    ask: (question: string, allowModel: boolean) =>
      send<Answer>({ action: 'ask', question, allowModel }),
  }
}
export type Controller = ReturnType<typeof usePlanner>
