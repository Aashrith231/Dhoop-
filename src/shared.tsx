import { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  Check,
  X,
  Cloud,
  CloudFog,
  CloudMoon,
  CloudSun,
  CloudRain,
  Snowflake,
  Moon,
  Sun,
  CloudLightning,
} from 'lucide-react'
import { type Hour, type Day } from './weather'
import { dateText } from './plan'

export function useLocal<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem('dhoop:' + key) || 'null') ?? fallback
    } catch {
      return fallback
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('dhoop:' + key, JSON.stringify(value))
    } catch {
      /* Keep in memory if storage is blocked. */
    }
  }, [value, key])
  return [value, setValue] as const
}

export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const el = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = el.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={el}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === el.current) close()
      }}
    >
      <div className="dialog-inner">
        <div className="between">
          <h2>{title}</h2>
          <button className="round" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Art({ id, laundry = false }: { id: number; laundry?: boolean }) {
  return (
    <span
      className={laundry ? 'art cloth' : 'art'}
      aria-hidden="true"
      style={{ backgroundPosition: ((id % 4) * 100) / 3 + '% ' + Math.floor(id / 4) * 100 + '%' }}
    />
  )
}

export function WeatherIcon({ hour: h, size = 24 }: { hour: Hour; size?: number }) {
  const night = h.altitude < 0
  const Icon =
    h.code >= 95
      ? CloudLightning
      : (h.code >= 71 && h.code <= 77) || [85, 86].includes(h.code)
        ? Snowflake
        : h.code >= 51
          ? CloudRain
          : h.code >= 45
            ? CloudFog
            : h.code === 3
              ? Cloud
              : h.code === 2
                ? night
                  ? CloudMoon
                  : CloudSun
                : night
                  ? Moon
                  : Sun
  return <Icon size={size} className="weather-icon" strokeWidth={1.7} aria-hidden="true" />
}

export function DayChooser({
  days,
  index,
  onChange,
}: {
  days: Day[]
  index: number
  onChange: (i: number) => void
}) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = row.current
    const selected = container?.children[index]
    if (!container || !selected) return
    const tab = selected.getBoundingClientRect()
    const viewport = container.getBoundingClientRect()
    if (tab.right > viewport.right) container.scrollLeft += tab.right - viewport.right
    if (tab.left < viewport.left) container.scrollLeft -= viewport.left - tab.left
  }, [index])
  return (
    <div className="switch" ref={row}>
      {days.map((d, i) => (
        <button key={d.date} aria-pressed={index === i} onClick={() => onChange(i)}>
          {i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dateText(d.date)}
        </button>
      ))}
    </div>
  )
}

export function Option({
  on,
  click,
  children,
}: {
  on: boolean
  click: () => void
  children: ReactNode
}) {
  return (
    <button className="option" aria-pressed={on} onClick={click}>
      {children}
      <span className="tick">{on && <Check size={15} />}</span>
    </button>
  )
}
