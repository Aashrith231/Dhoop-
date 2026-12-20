import { useState } from 'react'
import { CloudRain, Bell, Check, ChevronRight } from 'lucide-react'
import { Dialog, Art } from './shared'
import { clock, dateText, clothes, type Drying } from './plan'
import type { Controller } from './usePlanner'
import type { Simulation } from './planning'
import { todayIST, timeIST, type Day } from './weather'
import './tracking.css'

function summary(result: Drying) {
  return result.reason === 'dry'
    ? clock(result.end)
    : result.reason === 'rain'
      ? 'Rain risk'
      : 'Still damp at sunset'
}
function adjustment(factor: number) {
  return factor === 1
    ? 'Standard drying estimate'
    : Math.abs(Math.round(100 * (factor - 1))) +
        '% ' +
        (factor > 1 ? 'more' : 'less') +
        ' drying work allowed'
}
export function ServiceDetails({ api, close }: { api: Controller; close: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const { service, personal } = api
  return (
    <Dialog title="How Dhoop is running" close={close}>
      <dl className="service-list">
        <dt>Planning</dt>
        <dd>{service?.engine ?? 'Browser fallback'}</dd>
        {service?.engine === 'Lambda' && (
          <>
            <dt>Requests</dt>
            <dd>API Gateway</dd>
            <dt>Laundry checks</dt>
            <dd>EventBridge · 30 min</dd>
          </>
        )}
        <dt>Saved laundry</dt>
        <dd>{service?.storage ?? 'Unavailable'}</dd>
        <dt>Weather</dt>
        <dd>
          {api.data.source === 'live'
            ? 'Open-Meteo'
            : api.data.source === 'sample'
              ? 'Sample forecast'
              : 'Cached forecast'}
        </dd>
        <dt>Ask Dhoop</dt>
        <dd>{!service ? 'Unavailable' : service.modelEnabled ? 'Bedrock optional' : 'Local rules'}</dd>
        <dt>Updates</dt>
        <dd>
          {service?.emailEnabled
            ? 'In app & opt-in email'
            : service?.storage && service.storage !== 'Unavailable'
              ? 'In app'
              : 'Unavailable'}
        </dd>
      </dl>
      {service && (
        <p>
          {service.engine === 'Lambda'
            ? 'AWS Lambda computes'
            : 'The Lambda handler runs locally and computes'}{' '}
          your daily routine, sunshine windows and drying times.
        </p>
      )}
      {service && service.storage !== 'Unavailable' && (
        <>
          <h3>Laundry history</h3>
          <p>
            {adjustment(personal.factor)} · {personal.count} saved{' '}
            {personal.count === 1 ? 'report' : 'reports'}.
          </p>
          <p>
            Up to 20 reports and one tracked load are linked to this browser. Each early or damp report
            adjusts all fabrics by 10 percentage points, within 75–135% of the standard estimate.
          </p>
          {service.engine === 'Lambda' && (
            <details>
              <summary>Private alert setup</summary>
              <p>Use this device fingerprint as the stack’s OwnerKey for a private demo.</p>
              <code>{service.ownerKey}</code>
            </details>
          )}
          {(personal.count > 0 || personal.watch) && (
            <button
              className="plain"
              disabled={api.busy}
              onClick={() => {
                if (!confirm) setConfirm(true)
                else {
                  void api.change({ action: 'reset' }, 'Laundry history cleared.')
                  setConfirm(false)
                }
              }}
            >
              {confirm ? 'Confirm clearing tracked laundry and feedback' : 'Clear laundry history'}
            </button>
          )}
        </>
      )}
      {api.message && <p role="status">{api.message}</p>}
      <button className="primary wide" onClick={close}>
        Done
      </button>
    </Dialog>
  )
}

export function Tracking({
  api,
  day,
  result,
  now,
}: {
  api: Controller
  day: Day
  result?: Drying
  now: number
}) {
  const [demo, setDemo] = useState<Simulation>()
  const [demoing, setDemoing] = useState(false)
  const [demoError, setDemoError] = useState(false)
  const [email, setEmail] = useState(false)
  const {
    personal: { watch, count, factor },
    busy,
    service,
    loading,
  } = api
  const baseline = result && api.planner.plans[api.data.days.indexOf(day)]?.baseline[result.start]
  const canReport =
    watch && (watch.date < todayIST() || (watch.date === todayIST() && now >= watch.start))
  const enabled = service && service.storage !== 'Unavailable'
  const record = async (outcome: 'early' | 'on-time' | 'damp') => {
    if (!watch) return
    await api.change(
      { action: 'feedback', watchId: watch.id, outcome },
      'Report saved. Future drying estimates use your feedback.',
    )
  }
  const simulate = async () => {
    if (!result) return
    setDemoing(true)
    setDemoError(false)
    try {
      setDemo(await api.simulate(day.date, result.start))
    } catch {
      setDemoError(true)
    } finally {
      setDemoing(false)
    }
  }
  return (
    <div className="tracking">
      {count > 0 && (
        <p className="feedback-note">
          <Check size={16} />
          {adjustment(factor)} · {count} {count === 1 ? 'report' : 'reports'}
        </p>
      )}
      {result && baseline && (
        <div className="compare-times">
          <div>
            Standard<b>{summary(baseline)}</b>
          </div>
          <div>
            For you<b>{summary(result)}</b>
          </div>
        </div>
      )}
      {enabled && watch && (
        <div className="tracking-info">
          <Art laundry id={Object.keys(clothes).indexOf(watch.fabric)} />
          <h3>
            {watch.fabric} · {watch.city.name}
          </h3>
          <p>
            {dateText(watch.date)} · Hang at {clock(watch.start)}
            <br />
            First estimate {clock(watch.expected)}
          </p>
          {watch.change && (
            <p className="alert-change">
              <b>Plan updated</b>
              <br />
              {watch.change}
            </p>
          )}
          {watch.backup &&
            (watch.date > todayIST() || (watch.date === todayIST() && now < watch.start)) &&
            (watch.backup.date > todayIST() ||
              (watch.backup.date === todayIST() && now < watch.backup.start)) && (
              <p className="alert-change">
                <b>Better drying window</b>
                <br />
                {dateText(watch.backup.date)} · Hang at {clock(watch.backup.start)}, dry around{' '}
                {clock(watch.backup.end)}. Your tracked time stays the same.
              </p>
            )}
          <p>
            {watch.checks
              ? `${watch.checks} background check${watch.checks === 1 ? '' : 's'} · Last check`
              : 'Saved'}{' '}
            {dateText(todayIST(watch.checkedAt))}, {clock(timeIST(watch.checkedAt))} IST
          </p>
          {canReport ? (
            <>
              <b>How was the estimate?</b>
              <div className="reports">
                <button disabled={busy || loading} onClick={() => record('early')}>
                  Dry early
                </button>
                <button disabled={busy || loading} onClick={() => record('on-time')}>
                  On time
                </button>
                <button disabled={busy || loading} onClick={() => record('damp')}>
                  Still damp
                </button>
              </div>
              <small>
                Report once you know the outcome. This tunes future estimates across all fabrics.
              </small>
            </>
          ) : (
            <small>Come back after the hang time to report how it went.</small>
          )}
          <button
            className="plain"
            disabled={busy || loading}
            onClick={() => api.change({ action: 'cancel', watchId: watch.id }, 'Tracking stopped.')}
          >
            Stop tracking
          </button>
        </div>
      )}
      {!enabled && !loading && <p>Tracking is unavailable. You can still check drying times.</p>}
      {result?.reason === 'dry' && enabled && !watch && (
        <>
          {service.emailEnabled && (
            <label>
              <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} /> Send
              updates to my confirmed SNS subscription
            </label>
          )}
          <button
            className="primary"
            disabled={busy || loading}
            onClick={() =>
              api.change({ action: 'watch', date: day.date, start: result.start, email }, 'Load saved.')
            }
          >
            <Bell size={16} />
            Track this load
          </button>
          <small>
            Save this garment, city and time for forecast updates and drying feedback.{' '}
            {service.engine !== 'Lambda'
              ? 'Rechecked every 30 minutes while the local server runs.'
              : 'AWS checks every 30 minutes, even when you close Dhoop. Reopen to see updates.'}
          </small>
        </>
      )}
      {api.message && <p role="status">{api.message}</p>}
      {service && result?.reason === 'dry' && (
        <button className="plain rain-trial" disabled={demoing} onClick={simulate}>
          <CloudRain size={17} />
          What if it rains?
          <ChevronRight size={15} />
        </button>
      )}
      {demoError && <p role="alert">The forecast changed. Refresh and try another window.</p>}
      {demo && (
        <Dialog title="A change of weather" close={() => setDemo(undefined)}>
          <p>Simulation only · Your saved plan stays the same.</p>
          <div className="rain-compare">
            <p>Original estimate</p>
            <b>Dry around {clock(demo.before.end)}</b>
            <p>With a shower around {clock(demo.rainAt)}</p>
            <b>Bring it in by {clock(demo.after.end)}</b>
          </div>
          <p>
            Rain interrupts outdoor drying. Move this load under cover and check it before putting it
            away.
          </p>
          <button className="primary wide" onClick={() => setDemo(undefined)}>
            Back to my forecast
          </button>
        </Dialog>
      )}
    </div>
  )
}
