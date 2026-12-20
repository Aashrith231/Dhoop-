import { useState } from 'react'
import type { Controller } from './usePlanner'
import { Tracking } from './Tracking'
import { Drive } from './Drive'
import { visibilityLabel } from './driving'
import { remainingSunshine, type SunshineWindow } from './sunshine'
import {
  Bookmark,
  Check,
  Clapperboard,
  Coffee,
  CookingPot,
  Shuffle,
  Sun,
  ArrowRight,
} from 'lucide-react'
import { type Day, type Forecast, condition } from './weather'
import { clock, closestDryStart, dateText, range, duration, clothes, type Fabric } from './plan'
import { Art, DayChooser, WeatherIcon, useLocal } from './shared'
import { moods, picks, type Mood, type PickSet } from './picks'

function Sunshine({ from, windows }: { from: number; windows: SunshineWindow[] }) {
  const upcoming = remainingSunshine(windows, from)
  return (
    <div className="sunny">
      <Sun size={21} />
      <span>
        <b>
          {upcoming.length
            ? 'Sunny spells'
            : from
              ? 'No more sunny spells expected today'
              : 'Little direct sunshine expected'}
        </b>{' '}
        {upcoming
          .map((w) => (w.start === from ? 'Now until ' + clock(w.end) : range(w.start, w.end)))
          .join(' · ')}
      </span>
    </div>
  )
}

export function ForecastPage({
  sunshine,
  forecast,
  now,
  initialDay,
}: {
  sunshine: SunshineWindow[][]
  forecast: Forecast
  now: number
  initialDay: number
}) {
  const [index, setIndex] = useState(initialDay)
  const [showAll, setShowAll] = useState(false)
  const { days } = forecast
  const day = days[index]
  return (
    <div className="subpage">
      <h1>Weather forecast</h1>
      <DayChooser days={days} index={index} onChange={setIndex} />
      <section className="paper">
        <div className="between">
          <h2>{dateText(day.date, true)}</h2>
          <b>
            {Math.round(day.high)}° / {Math.round(day.low)}°
          </b>
        </div>
        <Sunshine from={index === 0 && !showAll ? now : 0} windows={sunshine[index]} />
        <Drive forecast={forecast} index={index} now={now} />
        {index === 0 && now >= 1 && (
          <button className="plain earlier" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Show from now' : 'Include earlier hours'}
          </button>
        )}
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Skies</th>
                <th>Visibility</th>
                <th>Temp.</th>
                <th>Feels like</th>
                <th>Humidity</th>
                <th>Wind</th>
                <th>Precip. chance</th>
              </tr>
            </thead>
            <tbody>
              {day.hours
                .filter((h) => index !== 0 || showAll || h.time >= Math.floor(now))
                .map((h) => (
                  <tr
                    key={h.time}
                    className={index === 0 && Math.floor(now) === h.time ? 'current' : ''}
                  >
                    <td>{clock(h.time)}</td>
                    <td>
                      <span>
                        <WeatherIcon hour={h} size={20} />
                        <span className="sky-report">
                          {condition(h.code)}
                          <small>{Math.round(h.cloud)}% cloud cover</small>
                        </span>
                      </span>
                    </td>
                    <td>{visibilityLabel(h.visibility)}</td>
                    <td>{Math.round(h.temp)}°C</td>
                    <td>{Math.round(h.feels)}°C</td>
                    <td>{h.humidity}%</td>
                    <td>{Math.round(h.wind)} km/h</td>
                    <td>{h.rain}%</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export function Laundry({
  api,
  days,
  now,
  initialDay,
  fabric,
  setFabric,
}: {
  initialDay: number
  days: Day[]
  now: number
  fabric: Fabric
  api: Controller
  setFabric: (f: Fabric) => void
}) {
  const [index, setIndex] = useState(initialDay)
  const [time, setTime] = useState<number>()
  const day = days[index]
  const from = index === 0 ? now : 0
  const { starts, best: anytime } = api.planner.plans[index]
  const result = time !== undefined ? starts[time] : anytime
  const dry = result?.reason === 'dry'
  const alternative = time !== undefined ? closestDryStart(starts, time, from) : undefined
  const next = api.planner.plans[index + 1].best
  const first = Math.ceil(day.sunrise * 4)
  const times = Array.from({ length: Math.ceil(day.sunset * 4) - first }, (_, i) => (i + first) / 4)
  function change(i: number) {
    setIndex(i)
    setTime(undefined)
  }
  const future = index === 0 ? 'tomorrow' : dateText(days[index + 1].date)
  return (
    <div className="subpage laundry">
      <h1>Will it dry?</h1>
      <DayChooser days={days.slice(0, 2)} index={index} onChange={change} />
      <div className="laundry-grid">
        <section className="paper">
          <h2>What’s on the line?</h2>
          <div className="chips">
            {Object.keys(clothes).map((f) => (
              <button key={f} aria-pressed={fabric === f} onClick={() => setFabric(f as Fabric)}>
                {f}
              </button>
            ))}
          </div>
          <label>
            Hang outside
            <select
              value={time ?? ''}
              onChange={(e) => setTime(e.target.value === '' ? undefined : Number(e.target.value))}
            >
              <option value="">Suggest a hang time</option>
              {times.map((t) => (
                <option key={t} value={t}>
                  {clock(t)}
                  {t < from ? ' · already hung' : ''}
                </option>
              ))}
            </select>
          </label>
          {index === 0 && <p>Already hung it up? Choose the time it went outside.</p>}
        </section>
        <section className="paper result" aria-live="polite">
          <Art laundry id={Object.keys(clothes).indexOf(fabric)} />
          <div className="eyebrow">
            {fabric} · {dateText(day.date)}
          </div>
          <h2>
            {dry
              ? 'Dry around ' + clock(result.end)
              : !result && day.sunset <= from
                ? 'Daylight is over'
                : result?.reason === 'rain'
                  ? 'Rain may interrupt drying'
                  : 'Unlikely to dry by sunset'}
          </h2>
          {result && (
            <p>
              {dry && result.start >= from ? 'Good day for drying. ' : ''}
              {result.start < from ? 'Outside from ' : dry ? 'Hang at ' : 'If you hang it at '}
              <b>{clock(result.start)}</b>
              {!dry && result.start >= from ? ', allow extra drying indoors. ' : '. '}
              {dry
                ? 'Allow about ' +
                  duration(result.end - result.start) +
                  ' and check the seams before bringing it in.'
                : result.reason === 'rain'
                  ? 'Rain risk around ' + clock(result.end) + '. Try a covered spot.'
                  : 'Check the fabric before sunset.'}
            </p>
          )}
          {alternative && time !== undefined && (
            <button className="plain" onClick={() => setTime(alternative.start)}>
              Try {clock(alternative.start)} · {duration(Math.abs(time - alternative.start))}{' '}
              {alternative.start < time ? 'earlier' : 'later'}
              <ArrowRight size={16} />
            </button>
          )}
          {!dry && !alternative && (
            <p>
              {next?.reason === 'dry'
                ? 'Try ' + future + ' from ' + clock(next.start) + ' to ' + clock(next.end) + '.'
                : 'The next day also looks tricky for this fabric.'}
            </p>
          )}
          {!dry && !alternative && index === 0 && (
            <button className="plain" onClick={() => change(1)}>
              Check tomorrow <ArrowRight size={16} />
            </button>
          )}
          {(index !== 0 || now < day.sunset || time !== undefined) && (
            <Sunshine from={from} windows={api.planner.sunshine[index]} />
          )}
          <Tracking api={api} day={day} result={result} now={now} key={day.date + fabric + time} />
          <details>
            <summary>How we estimate drying</summary>
            <p>
              We add up 15-minute drying estimates based on fabric, humidity, wind, temperature and
              sunlight. A rain forecast or at least a 40% chance of precipitation interrupts drying.
              Times assume spin-dried clothes in the open. Shade, thick seams and extra water can slow
              drying. These estimates haven’t been tested against measured drying times yet.
            </p>
          </details>
        </section>
      </div>
    </div>
  )
}

function Pairing({ pick }: { pick: PickSet }) {
  return (
    <div className="pair">
      <section className="paper">
        <span className="category">
          <Clapperboard /> Watch
        </span>
        <h2>{pick.movie.name}</h2>
        <small>
          {pick.movie.year} · {pick.movie.language}
        </small>
        <p>{pick.movie.note}</p>
      </section>
      {[pick.drink, pick.food].map((recipe, i) => (
        <section key={i} className="paper">
          <span className="category">
            {i ? (
              <>
                <CookingPot /> Eat
              </>
            ) : (
              <>
                <Coffee /> Sip
              </>
            )}
          </span>
          <h2>{recipe.name}</h2>
          <small>{recipe.minutes} min</small>
          <p>{recipe.recipe}</p>
        </section>
      ))}
    </div>
  )
}
type Filter = 'vegan' | 'quick' | 'caffeineFree'
export function Cosy({ date, requested }: { date: string; requested?: string }) {
  const [mood, setMood] = useLocal<Mood | 'Any'>('mood', 'Any')
  const [filters, setFilters] = useLocal<Filter[]>('filters', [])
  const [saved, setSaved] = useLocal<string[]>('saved', [])
  const [selection, select] = useLocal('pairing', { date: '', id: '' })
  const [library, setLibrary] = useState(false)
  const matches = picks.filter((p) => (mood === 'Any' || p.mood === mood) && filters.every((f) => p[f]))
  const [linked, setLinked] = useState(requested)
  const pick =
    matches.find((p) => p.id === linked) ||
    (date === selection.date && matches.find((p) => p.id === selection.id)) ||
    matches[Math.floor(Date.parse(date) / 86400000) % matches.length]
  const toggle = (id: string) =>
    setSaved(saved.includes(id) ? saved.filter((i) => i !== id) : [...saved, id])
  function shuffle() {
    const rest = matches.filter((p) => p.id !== pick.id)
    setLinked(undefined)
    if (rest.length) select({ date, id: rest[Math.floor(Math.random() * rest.length)].id })
  }
  const labels = { vegan: 'Vegan', caffeineFree: 'Caffeine-free', quick: '15 min or less' }
  return (
    <div className="subpage cosy-page">
      <div className="cosy-hero">
        <h1>Cosy picks</h1>
        <p>A winter film, a warm drink and something good to eat.</p>
      </div>
      <div className="between pick-nav">
        <div className="switch">
          {(['Any', ...moods] as const).map((m) => (
            <button
              key={m}
              aria-pressed={!library && mood === m}
              onClick={() => {
                setLibrary(false)
                setLinked(undefined)
                setMood(m)
              }}
            >
              {m === 'Any' ? 'All moods' : m}
            </button>
          ))}
        </div>
        <button className="plain" aria-pressed={library} onClick={() => setLibrary(!library)}>
          <Bookmark size={17} />
          {library ? 'Back to picks' : 'Saved (' + saved.length + ')'}
        </button>
      </div>
      {library ? (
        <>
          {!saved.length && <p>Save a pairing to find it here later.</p>}
          {saved
            .map((id) => picks.find((p) => p.id === id))
            .map(
              (p) =>
                p && (
                  <div key={p.id}>
                    <button className="plain" onClick={() => toggle(p.id)}>
                      Remove from saved
                    </button>
                    <Pairing pick={p} />
                  </div>
                ),
            )}
        </>
      ) : (
        <>
          {linked && !matches.some((p) => p.id === linked) && (
            <p>
              Your requested pairing doesn’t match your current filters. Showing a match for your saved
              preferences.
            </p>
          )}
          <div className="filters">
            {(Object.keys(labels) as Filter[]).map((f) => (
              <label key={f}>
                <input
                  type="checkbox"
                  checked={filters.includes(f)}
                  onChange={(e) =>
                    setFilters(e.target.checked ? [...filters, f] : filters.filter((v) => v !== f))
                  }
                />
                {labels[f]}
              </label>
            ))}
          </div>
          <div className="between actions">
            <h2>Tonight’s pairing</h2>
            <div>
              <button className="soft" onClick={() => toggle(pick.id)}>
                {saved.includes(pick.id) ? <Check size={16} /> : <Bookmark size={16} />}
                {saved.includes(pick.id) ? 'Saved' : 'Save'}
              </button>
              <button className="primary" onClick={shuffle} disabled={matches.length <= 1}>
                <Shuffle size={16} /> Shuffle
              </button>
            </div>
          </div>
          {matches.length === 1 && (
            <p>Only one match. Try another mood or loosen a filter to shuffle.</p>
          )}
          <Pairing pick={pick} />
        </>
      )}
    </div>
  )
}
