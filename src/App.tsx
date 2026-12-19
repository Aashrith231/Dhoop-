import { useState, useEffect } from 'react'

import {
  LayoutGrid,
  Shirt,
  Coffee,
  Settings,
  MapPin,
  ChevronDown,
  CloudSun,
  RefreshCw,
  Search,
  Check,
} from 'lucide-react'
import {
  cities,
  loadWeather,
  sampleWeather,
  searchCities,
  timeIST,
  todayIST,
  type City,
} from './weather'
import { clock, type Fabric } from './plan'
import { useLocal, Dialog, Option } from './shared'
import { Hero, Daily, SunCard, Tonight } from './Today'
import { ForecastPage, Laundry, Cosy } from './Pages'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './style.css'

const links = [
  ['today', 'Today', LayoutGrid],
  ['forecast', 'Forecast', CloudSun],
  ['laundry', 'Laundry', Shirt],
  ['cosy', 'Cosy picks', Coffee],
] as const

function CityDialog({
  city,
  choose,
  close,
}: {
  city: City
  choose: (c: City) => void
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const [list, setList] = useState(cities)
  const [pending, setPending] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    setPending(true)
    setList(cities.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase())))
    const timer = setTimeout(
      () =>
        searchCities(query, request.signal).then((found) => {
          if (!request.signal.aborted) {
            setList(found)
            setPending(false)
          }
        }),
      300,
    )
    return () => {
      request.abort()
      clearTimeout(timer)
    }
  }, [query])
  return (
    <Dialog title="Choose your city" close={close}>
      <label className="search">
        <Search />
        <input
          autoFocus
          placeholder="Search cities in India"
          aria-label="Search cities in India"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="city-list">
        {list.map((c) => (
          <Option
            key={c.lat + ',' + c.lon}
            on={city.lat === c.lat && city.lon === c.lon}
            click={() => choose(c)}
          >
            {c.name} <small>{c.state}</small>
          </Option>
        ))}
        {!list.length && (
          <p>{pending ? 'Searching…' : 'No cities found. Check your spelling or try a nearby city.'}</p>
        )}
      </div>
    </Dialog>
  )
}
export function App() {
  const [page, setPage] = useState(location.hash.slice(1))
  const [city, setCity] = useLocal('city', cities[0])
  const [name, setName] = useLocal('name', import.meta.env.DEV ? 'Ashrith' : '')
  const [fabric, setFabric] = useLocal<Fabric>('fabric', 'Cotton shirt')
  const [ids, setIds] = useLocal('routine', [0, 1, 2, 3, 6])
  const [data, setData] = useState(() => sampleWeather(city))
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState('')
  const [now, setNow] = useState(Date.now)
  const [refresh, setRefresh] = useState(0)
  const date = todayIST(now),
    hour = timeIST(now)
  useEffect(() => {
    function change() {
      setPage(location.hash.slice(1))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('hashchange', change)
    }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    function update() {
      setLoading(true)
      loadWeather(city, controller.signal).then((result) => {
        if (!controller.signal.aborted) {
          setData(result)
          setLoading(false)
        }
      })
    }
    update()
    const interval = setInterval(update, 1800000)
    window.addEventListener('online', update)
    return () => {
      controller.abort()
      clearInterval(interval)
      window.removeEventListener('online', update)
    }
  }, [city, date, refresh])
  const close = () => setModal('')
  const days = data.days
  const [planDate, setPlanDate] = useState('')
  const chosen = days.slice(0, 2).findIndex((d) => d.date === planDate)
  const planIndex = chosen < 0 ? (hour >= days[0].sunset ? 1 : 0) : chosen
  const [path, dayParam] = page.split('/')
  const current = links.find(([key]) => key === path)?.[0] || 'today'
  const initialDay = dayParam === '1' ? 1 : 0
  const status = loading
    ? data.source === 'sample'
      ? 'Sample weather · Fetching forecast…'
      : 'Updating forecast…'
    : data.source === 'sample'
      ? 'Live weather unavailable · Sample weather'
      : (data.source === 'cached' ? 'Offline · Saved at ' : 'Updated ') +
        clock(timeIST(data.updatedAt)) +
        ' IST'
  return (
    <>
      <header>
        <div className="wrap top">
          <a href="#today" className="brand">
            <img alt="" src="/sun.svg" />
            dhoop
          </a>
          <nav aria-label="Main">
            {links.map(([key, title, Icon]) => (
              <a key={key} href={'#' + key} aria-current={current === key ? 'page' : undefined}>
                <Icon size={18} />
                {title}
              </a>
            ))}
          </nav>
          <div className="tools">
            <button className="location" onClick={() => setModal('city')}>
              <MapPin size={18} />
              <span>{city.name}</span>
              <ChevronDown size={15} />
            </button>
            <button
              className="settings round"
              aria-label="Settings"
              onClick={() => setModal('settings')}
            >
              <Settings size={21} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {data.source !== 'live' && current !== 'cosy' && (
          <button className="status" disabled={loading} onClick={() => setRefresh((x) => x + 1)}>
            <RefreshCw size={14} />
            {status}
            {!loading && ' · Retry'}
          </button>
        )}
        {current === 'today' ? (
          <>
            <Hero day={days[0]} now={hour} name={name} />
            <div className="dashboard">
              <Daily
                key={date}
                index={planIndex}
                setIndex={(i) => setPlanDate(days[i].date)}
                now={hour}
                days={days}
                fabric={fabric}
                ids={ids}
                setIds={setIds}
              />
              <aside>
                <SunCard day={days[planIndex]} now={hour} index={planIndex} />
                <Tonight />
              </aside>
            </div>
          </>
        ) : current === 'forecast' ? (
          <ForecastPage key={page} initialDay={initialDay} days={days} now={hour} />
        ) : current === 'laundry' ? (
          <Laundry
            key={page + date + city.name}
            initialDay={initialDay}
            days={days}
            now={hour}
            fabric={fabric}
            setFabric={setFabric}
          />
        ) : (
          <Cosy date={date} />
        )}
      </main>
      <footer className="wrap">
        <span>
          Weather by{' '}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo
          </a>{' '}
          · Cities by{' '}
          <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">
            GeoNames
          </a>
        </span>
        <button disabled={loading} onClick={() => setRefresh((x) => x + 1)} aria-label="Refresh weather">
          <RefreshCw size={13} />
          {status}
        </button>
      </footer>
      {modal === 'city' && (
        <CityDialog
          city={city}
          choose={(c) => {
            if (c !== city) {
              setData(sampleWeather(c))
              setLoading(true)
              setCity(c)
            }
            close()
          }}
          close={close}
        />
      )}
      {modal === 'settings' && (
        <Dialog title="Settings" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setName(String(new FormData(e.currentTarget).get('name')).trim())
              close()
            }}
          >
            <label>
              Your first name
              <input name="name" maxLength={16} defaultValue={name} placeholder="Optional" />
            </label>
            <p>Leave blank for a simple greeting. Your name and preferences stay in this browser.</p>
            <button type="button" className="option" onClick={() => setModal('city')}>
              <MapPin size={18} />
              {city.name} <small>Change city</small>
            </button>
            <button className="primary wide">
              <Check /> Save settings
            </button>
          </form>
        </Dialog>
      )}
    </>
  )
}
