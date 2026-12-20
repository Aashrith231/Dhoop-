import type { City, Forecast } from './weather.ts'
import {
  activityNames,
  bestDrying,
  dailyPlan,
  estimate,
  sunnyWindows,
  type Drying,
  type Fabric,
} from './plan.ts'

export type Outcome = 'early' | 'on-time' | 'damp'
export type Watch = {
  id: string
  city: City
  fabric: Fabric
  date: string
  start: number
  expected: number
  current: Drying
  checkedAt: number
  checks?: number
  backup?: { date: string; start: number; end: number }
  change?: string
  email: boolean
}

export type Command =
  | { action: 'plan' }
  | { action: 'watch'; date: string; start: number; email: boolean }
  | { action: 'cancel'; watchId: string }
  | { action: 'feedback'; watchId: string; outcome: Outcome }
  | { action: 'reset' }
  | { action: 'ask'; question: string; allowModel: boolean }
  | { action: 'simulate'; date: string; start: number }

export type Context = { city: City; fabric: Fabric }
export type Personal = { count: number; factor: number; watch?: Watch }
export type Planner = ReturnType<typeof compute>
export type Service = {
  engine: 'Lambda' | 'Local handler' | 'SAM build · local'
  storage: 'DynamoDB' | 'DynamoDB Local' | 'Unavailable'
  modelEnabled: boolean
  ownerKey?: string
  emailEnabled: boolean
}
export type Bundle = { forecast: Forecast; planner: Planner; personal: Personal; service: Service }
export type Answer = { answer: string; source: string; link: string }
export type Simulation = { before: Drying; after: Drying; change: string; rainAt: number }

// Produce the whole plan in one request. A change of hang time needs no extra network trip.
export function compute(forecast: Forecast, fabric: Fabric, now: number, factor = 1) {
  const ids = activityNames.map((_, i) => i)
  const plans = forecast.days.slice(0, 3).map((day, index) => {
    const from = index === 0 ? now : 0
    const starts: Record<string, Drying> = {}
    const baseline: Record<string, Drying> = {}
    if (index < 2) {
      for (let quarter = Math.ceil(day.sunrise * 4); quarter / 4 < day.sunset; quarter++) {
        starts[quarter / 4] = estimate(day, fabric, quarter / 4, factor)
        if (factor !== 1) baseline[quarter / 4] = estimate(day, fabric, quarter / 4)
      }
    }
    return {
      activities: dailyPlan(day, ids, fabric, from, factor),
      best: bestDrying(day, fabric, from, factor),
      starts,
      baseline,
    }
  })
  return { fabric, plans, sunshine: forecast.days.map(sunnyWindows) }
}
