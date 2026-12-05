import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { Ring, useToast } from '../ui'

const PRESETS = [12, 14, 16, 18, 20]

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [active])
  return now
}

const hm = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60000))
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}
const time = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

export function FastCard({ compact }: { compact?: boolean }) {
  const fast = useStore((s) => s.fast)
  const target = useStore((s) => s.fastTargetH)
  const start = useStore((s) => s.startFast)
  const end = useStore((s) => s.endFast)
  const setT = useStore((s) => s.setFastTarget)
  const now = useNow(!!fast)
  const toast = useToast()
  const elapsed = fast ? now - fast.start : 0
  const goalMs = (fast?.targetH ?? target) * 3600000
  const done = fast && elapsed >= goalMs
  const size = compact ? 120 : 220

  return (
    <div className="card">
      <div className={compact ? 'row' : 'stack'} style={{ gap: 20, justifyItems: 'center', alignItems: compact ? 'center' : undefined }}>
        <Ring value={elapsed} max={goalMs} color={done ? 'var(--grn)' : 'var(--c)'} size={size} stroke={compact ? 10 : 16}>
          {fast ? (
            <>
              <b style={{ fontSize: compact ? 24 : 40 }}>{hm(elapsed)}</b>
              <span className="small mut">{done ? 'goal reached' : `of ${fast.targetH}h`}</span>
            </>
          ) : (
            <>
              <b style={{ fontSize: compact ? 24 : 40 }}>{target}h</b>
              <span className="small mut">fast</span>
            </>
          )}
        </Ring>
        <div className="grow stack" style={{ gap: 10, width: '100%' }}>
          {fast ? (
            <p className="small mut" style={{ margin: 0 }}>
              Started {time(fast.start)}. {done ? 'You can eat any time.' : `Eat at ${time(fast.start + goalMs)}.`}
            </p>
          ) : (
            !compact && <p className="small mut center" style={{ margin: 0 }}>Pick a fasting window and start the timer when you finish eating.</p>
          )}
          {!fast && !compact && (
            <div className="chips" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
              {PRESETS.map((h) => (
                <button key={h} className="chip" aria-pressed={h === target} onClick={() => setT(h)}>
                  {h}:{24 - h}
                </button>
              ))}
            </div>
          )}
          <button
            className={`btn block ${fast ? 'ghost' : ''}`}
            onClick={() => {
              if (fast) {
                end()
                toast(`Fast ended at ${hm(elapsed)}`)
              } else start()
            }}
          >
            {fast ? 'End fast' : `Start ${target}h fast`}
          </button>
          {!fast && compact && <p className="small mut" style={{ margin: 0 }}>Change the window on the Fasting tab.</p>}
        </div>
      </div>
    </div>
  )
}

export function FastScreen() {
  const fasts = useStore((s) => s.fasts)
  const week = fasts.filter((f) => f.end && f.end > Date.now() - 7 * 864e5)
  const hit = week.filter((f) => f.end! - f.start >= f.targetH * 3600000).length
  return (
    <>
      <div className="top">
        <h1>Fasting</h1>
      </div>
      <FastCard />
      {fasts.length > 0 && (
        <>
          <h2 className="section-title">
            This week: {hit} of {week.length} fasts hit the goal
          </h2>
          <div className="card" style={{ padding: '4px 16px' }}>
            {fasts.slice(0, 20).map((f) => {
              const ok = f.end! - f.start >= f.targetH * 3600000
              return (
                <div className="item" key={f.start}>
                  <div className="grow">
                    <div className="t">{new Date(f.start).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</div>
                    <div className="s">
                      {time(f.start)} to {time(f.end!)} · goal {f.targetH}h
                    </div>
                  </div>
                  <div className="k" style={{ color: ok ? 'var(--grn)' : 'var(--mut)' }}>{hm(f.end! - f.start)}</div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
