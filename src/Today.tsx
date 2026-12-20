import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Droplets,
  Wind,
  Sunset,
  Sunrise,
  Plus,
  Check,
  Sun,
  Clock3,
  ChevronDown,
  CloudSun,
} from 'lucide-react'
import { condition, type Day } from './weather'
import { longestRemainingSunshine, nextSunshine, type SunshineWindow } from './sunshine'
import './sunshine.css'
import {
  clock,
  duration,
  range,
  dateText,
  clothes,
  activityNames,
  type Activity,
  type Fabric,
} from './plan'
import { Dialog, Art, WeatherIcon, Option } from './shared'

export function Hero({
  day,
  days,
  sunshine,
  now,
  name,
  snow,
  children,
}: {
  day: Day
  days: Day[]
  sunshine: SunshineWindow[][]
  now: number
  name: string
  snow: boolean
  children: React.ReactNode
}) {
  const h = day.hours[Math.floor(now)]
  const sun = nextSunshine(days, sunshine, now)
  const greeting = now < 12 ? 'morning' : now < 17 ? 'afternoon' : 'evening'
  return (
    <section className="hero with-sunshine">
      {snow && <div className="snowfall" aria-hidden="true" />}
      {children}
      <div className="date">
        <CalendarDays size={17} />
        {dateText(day.date, true)}
      </div>
      <h1>
        Good {greeting}
        {name && ', '}
        <span>{name}</span>
      </h1>
      <div className="temperature">
        <strong>
          {Math.round(h.temp)}°<small>C</small>
        </strong>
        <div className="conditions">
          <b>
            <WeatherIcon hour={h} size={21} />
            {condition(h.code)}
          </b>
          <div className="cloud-summary">
            <span>Feels like {Math.round(h.feels)}°</span>
            <span>{Math.round(h.cloud)}% cloud cover</span>
          </div>
        </div>
      </div>
      <div className="hero-stats">
        <span title="Humidity">
          <Droplets />
          {h.humidity}% <em>humidity</em>
        </span>
        <span title="Wind speed">
          <Wind />
          {Math.round(h.wind)} km/h
        </span>
        <span title="Sunset">
          <Sunset />
          {clock(day.sunset)}
        </span>
      </div>
      <a className="sun-outlook" href={'#forecast/' + sun.index}>
        <CloudSun size={26} aria-hidden="true" />
        <span>
          <small>{sun.title}</small>
          <b>{sun.text.replace(/ (?=[ap]m\b)/g, '\u00a0')}</b>
        </span>
        <ChevronRight size={17} aria-hidden="true" />
      </a>
      <a href="#forecast" className="forecast-link">
        Hourly forecast <ArrowUpRight size={16} />
      </a>
    </section>
  )
}

export function SunCard({
  day,
  now,
  index,
  windows,
}: {
  day: Day
  now: number
  index: number
  windows: SunshineWindow[]
}) {
  const span = day.sunset - day.sunrise
  const clearest = longestRemainingSunshine(windows, index === 0 ? now : 0)
  const daylight = index === 0 && now > day.sunrise && now < day.sunset
  const progress = daylight ? (now - day.sunrise) / span : 0.5
  const sunX = 12 + 336 * progress,
    sunY = 106 - 320 * progress * (1 - progress)
  return (
    <section className="paper sun-card">
      <div className="between">
        <h2>{index ? 'Tomorrow’s sun' : 'Sunlight today'}</h2>
        <a className="more" href={'#forecast/' + index}>
          Details <ArrowRight size={16} />
        </a>
      </div>
      <div className="arc">
        <svg viewBox="0 0 360 114" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#ffbc39" stopOpacity=".4" />
              <stop offset="1" stopColor="#ffc65b" stopOpacity=".04" />
            </linearGradient>
          </defs>
          <path d="M12 106 Q180 -54 348 106Z" fill="url(#glow)" />
          <path
            d="M12 106 Q180 -54 348 106"
            fill="none"
            stroke="#e9a23c"
            strokeWidth="1.6"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
          <path d="M0 106H360" stroke="#dbccb1" />
          {[12, 348].map((x) => (
            <circle key={x} cx={x} cy="106" r="4" fill="#ee993c" />
          ))}
        </svg>
        <span className="arc-sun" style={{ left: sunX / 3.6 + '%', top: sunY / 1.14 + '%' }}>
          <Sun size={35} strokeWidth={1.8} fill="currentColor" />
        </span>
        <div className="daylength">
          <b>{duration(span)}</b>of daylight
        </div>
      </div>
      <div className="between rise-set">
        <div>
          <Sunrise />
          <div>
            Sunrise <b>{clock(day.sunrise)}</b>
          </div>
        </div>
        <div>
          <div>
            Sunset <b>{clock(day.sunset)}</b>
          </div>
          <Sunset />
        </div>
      </div>
      <div className="brightest">
        {clearest ? (
          <>
            <span>Longest sunny spell</span>
            <b>
              {index === 0 && clearest.start === now
                ? 'Now until ' + clock(clearest.end)
                : range(clearest.start, clearest.end)}
            </b>
          </>
        ) : index === 0 ? (
          'No more sunshine expected today'
        ) : (
          'Little direct sunshine expected'
        )}
      </div>
    </section>
  )
}

export function Daily({
  days,
  index,
  setIndex,
  now,
  fabric,
  ids,
  setIds,
  activities,
}: {
  activities: Activity[]
  index: number
  setIndex: (index: number) => void
  days: Day[]
  now: number
  fabric: Fabric
  ids: number[]
  setIds: (ids: number[]) => void
}) {
  const [active, setActive] = useState<Activity>()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<number[]>([])
  const [picking, setPicking] = useState(false)
  const day = days[index]
  const plan = activities.filter((a) => ids.includes(a.id))
  const edit = () => {
    setDraft(ids)
    setEditing(true)
  }
  const close = () => {
    setActive(undefined)
    setPicking(false)
    setEditing(false)
  }
  return (
    <section className="paper plan">
      <div className="between">
        <button className="plan-title" aria-label="Change plan date" onClick={() => setPicking(true)}>
          <h2>{index === 0 ? 'Today’s' : 'Tomorrow’s'} plan</h2>
          <ChevronDown size={19} />
        </button>
        <button className="soft" onClick={edit}>
          <Plus size={17} />
          {ids.length === 8 ? 'Edit activities' : 'Add activity'}
        </button>
      </div>
      <div className="rows">
        {plan.map((a) => (
          <button className="activity" key={a.id} onClick={() => setActive(a)}>
            <Art id={a.id === 0 ? Object.keys(clothes).indexOf(fabric) : a.id} laundry={a.id === 0} />
            <span className="activity-copy">
              <b>{a.title}</b>
              <small>{a.note}</small>
            </span>
            <span className="slot">{a.start != null ? range(a.start, a.end!) : 'Skip'}</span>
            <ChevronRight size={18} />
          </button>
        ))}
      </div>
      {editing && (
        <Dialog title="Plan your routine" close={close}>
          <p>Choose which activities appear in your daily plan.</p>
          {activityNames.map((name, i) => (
            <Option
              key={i}
              on={draft.includes(i)}
              click={() => setDraft(draft.includes(i) ? draft.filter((d) => d !== i) : [...draft, i])}
            >
              <Art id={i} />
              {name}
            </Option>
          ))}
          <button
            disabled={!draft.length}
            className="primary wide"
            onClick={() => {
              setIds(draft)
              close()
            }}
          >
            <Check /> Save activities
          </button>
        </Dialog>
      )}
      {picking && (
        <Dialog title="Choose a day" close={close}>
          {days.slice(0, 2).map((d, i) => (
            <Option
              key={d.date}
              on={i === index}
              click={() => {
                setIndex(i)
                close()
              }}
            >
              {i === 0 ? 'Today · ' : i === 1 ? 'Tomorrow · ' : ''}
              {dateText(d.date, true)}
            </Option>
          ))}
        </Dialog>
      )}
      {active && (
        <Dialog title={active.title} close={close}>
          <div className="summary">
            <Art
              id={active.id === 0 ? Object.keys(clothes).indexOf(fabric) : active.id}
              laundry={active.id === 0}
            />
            <div>
              {dateText(day.date, true)}
              <b>{active.start != null ? range(active.start, active.end!) : active.note}</b>
            </div>
          </div>
          <p>{active.why}</p>
          {active.start != null && (
            <p className="note">
              <Clock3 size={16} /> {active.note}
            </p>
          )}
          <a
            className="primary wide"
            href={
              active.id === 0 ? '#laundry/' + index : active.id === 6 ? '#cosy' : '#forecast/' + index
            }
            onClick={close}
          >
            {active.id === 0
              ? 'Check drying times'
              : active.id === 6
                ? 'See cosy picks'
                : 'View forecast'}
            <ArrowRight />
          </a>
          {ids.length > 1 && (
            <button
              className="plain wide"
              onClick={() => {
                setIds(ids.filter((i) => i !== active.id))
                close()
              }}
            >
              Remove from routine
            </button>
          )}
        </Dialog>
      )}
    </section>
  )
}

export function Tonight() {
  return (
    <a className="tonight" href="#cosy">
      <h2>Cosy picks</h2>
      <p>
        A winter movie, a warm
        <br />
        drink & a bite to eat.
      </p>
      <span>
        See picks <ArrowRight size={17} />
      </span>
    </a>
  )
}
