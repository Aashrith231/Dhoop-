import { CarFront, ChevronRight, CloudFog, Eye, Snowflake } from 'lucide-react'
import { drivingWindow, visibilityLabel } from './driving'
import { dateText, range } from './plan'
import type { Forecast } from './weather'
import './drive.css'

export function Drive({
  forecast,
  index,
  now,
  home = false,
}: {
  forecast: Forecast
  index: number
  now: number
  home?: boolean
}) {
  const { days, source } = forecast
  const day = days[index]
  const live = source === 'live' && Date.now() - forecast.updatedAt < 30 * 60_000
  const selected = live ? drivingWindow(days, index, now) : undefined
  const tomorrow =
    home && index === 0 && selected && !selected.slot ? drivingWindow(days, 1, now) : undefined
  const result = tomorrow?.slot ? tomorrow : selected
  const target = tomorrow?.slot ? 1 : index
  const label = target === 1 ? 'Tomorrow' : target === 0 ? 'Today' : dateText(day.date)
  const Icon =
    !result?.slot && /snow|ice/i.test(result?.reason ?? '')
      ? Snowflake
      : !result?.slot && /fog|visibility/i.test(result?.reason ?? '')
        ? CloudFog
        : CarFront
  return (
    <section className={home ? 'drive paper' : 'drive drive-inline'} aria-label="Driving outlook">
      <div className="drive-heading">
        <Icon size={23} aria-hidden="true" />
        <h2>Driving outlook</h2>
        {home && (
          <a className="more" aria-label="View driving forecast" href={'#forecast/' + target}>
            Forecast <ChevronRight size={16} />
          </a>
        )}
      </div>
      {!result ? (
        <p>Driving suggestions need a current forecast. Refresh the weather to check again.</p>
      ) : (
        <>
          <div className="drive-time">
            <b>
              {label} ·{' '}
              {result.slot ? range(result.slot.start, result.slot.end) : 'No clear two-hour window'}
            </b>
            {result.slot && (
              <span>
                <Eye size={16} />
                Visibility ≥ {visibilityLabel(result.slot.visibility)}
              </span>
            )}
          </div>
          <p>{result.reason}</p>
          {tomorrow?.slot && selected && <p className="drive-caution">Today · {selected.reason}</p>}
          <p className="drive-caution">
            City forecast only. Check for ice, closures and local advisories along your route before
            leaving.
          </p>
          <details>
            <summary>How we compare hours</summary>
            <p>
              We compare pairs of full daylight hours and favour the highest minimum visibility. Both
              hours need at least 5 km visibility, temperatures above 2°C, winds below 40 km/h, less than
              a 40% chance of precipitation and no forecast fog, snow, rain or storms. We also skip
              windows following snow or freezing weather codes in the previous 24 hours of available
              forecast data.
            </p>
            <p>
              These are Dhoop’s filters. They cannot confirm road safety. If fog or snow affects your
              route, consider delaying your trip.
            </p>
          </details>
        </>
      )}
    </section>
  )
}
