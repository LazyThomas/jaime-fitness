import { useMemo, useRef, useState } from 'react'
import { addDays, fmtWeight, kgToLb, lbToKg, parseKey, prettyDay, r1, shownWeight, todayKey } from '../lib/calc'
import { streaks } from '../lib/derived'
import { useStore, weightOn } from '../lib/store'
import { Icon, NumInput, Sheet, useToast } from '../ui'
import { useMilestones } from '../lib/milestones'

const RANGES = [
  { id: '1m', label: '1M', days: 30 },
  { id: '3m', label: '3M', days: 91 },
  { id: '6m', label: '6M', days: 182 },
  { id: 'all', label: 'All', days: 100000 },
]

export function Progress() {
  const profile = useStore((s) => s.profile)!
  const weights = useStore((s) => s.weights)
  const days = useStore((s) => s.days)
  const [range, setRange] = useState('3m')
  const [logOpen, setLogOpen] = useState(false)
  const units = profile.units
  const st = streaks(days)
  const ms = useMilestones()

  const all = useMemo(
    () =>
      Object.entries(weights)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, kg]) => ({ k, kg })),
    [weights],
  )
  // Exponentially smoothed trend so daily water-weight swings don't dominate.
  const trend = useMemo(() => {
    let t = all[0]?.kg ?? 0
    return all.map((p) => (t = t + 0.25 * (p.kg - t)))
  }, [all])
  const current = weightOn(todayKey(), weights, profile.startWeightKg)
  const start = all[0]?.kg ?? profile.startWeightKg
  const change = current - start
  const lastTrend = trend[trend.length - 1] ?? current
  const toGoal = profile.goalWeightKg != null ? lastTrend - profile.goalWeightKg : null

  const span = RANGES.find((r) => r.id === range)!.days
  const from = addDays(todayKey(), -span)
  const pts = all.map((p, i) => ({ ...p, t: trend[i] })).filter((p) => p.k >= from)

  return (
    <>
      <div className="top">
        <h1>Progress</h1>
        <button className="btn sm" onClick={() => setLogOpen(true)}>{Icon.plus} Log weight</button>
      </div>

      <div className="grid3">
        <Tile label="Current" v={fmtWeight(current, units)} />
        <Tile label="Since start" v={`${change > 0 ? '+' : ''}${shownWeight(change, units)} ${units === 'imperial' ? 'lb' : 'kg'}`} />
        <Tile label="To goal" v={toGoal == null ? 'Set goal' : Math.abs(toGoal) < 0.2 ? 'Reached' : fmtWeight(Math.abs(toGoal), units)} />
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <div className="row between" style={{ marginBottom: 8 }}>
          <h3>Weight</h3>
          <div className="seg" style={{ padding: 3 }}>
            {RANGES.map((r) => (
              <button key={r.id} aria-pressed={range === r.id} onClick={() => setRange(r.id)} style={{ minHeight: 30, padding: '0 10px' }}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
        {pts.length < 2 ? (
          <p className="empty">Log your weight a couple of times to see the trend line.</p>
        ) : (
          <WeightChart pts={pts} units={units} goal={profile.goalWeightKg} />
        )}
        <p className="small mut" style={{ margin: '6px 0 0' }}>Dots are weigh-ins. The line is the smoothed trend, which matters more than any single day.</p>
      </div>

      <h2 className="section-title">Streak</h2>
      <div className="grid3">
        <Tile label="Current" v={`${st.current} day${st.current === 1 ? '' : 's'}`} accent />
        <Tile label="Best" v={`${st.best} day${st.best === 1 ? '' : 's'}`} />
        <Tile label="Days logged" v={String(st.total)} />
      </div>

      <h2 className="section-title">Milestones</h2>
      <div className="grid3">
        {ms.map((m) => (
          <div className="badge" key={m.id} data-got={m.got} title={m.hint}>
            <span className="e" aria-hidden>{m.emoji}</span>
            <span>{m.label}</span>
            <span className="small mut" style={{ fontWeight: 400 }}>{m.got ? 'Earned' : m.hint}</span>
          </div>
        ))}
      </div>

      {all.length > 0 && (
        <>
          <h2 className="section-title">Weigh-ins</h2>
          <WeighInList units={units} />
        </>
      )}

      <WeightSheet open={logOpen} onClose={() => setLogOpen(false)} />
    </>
  )
}

function Tile({ label, v, accent }: { label: string; v: string; accent?: boolean }) {
  return (
    <div className="card" style={{ padding: 12 }}>
      <div className="small mut">{label}</div>
      <div className="num" style={{ fontSize: 20, fontWeight: 600, color: accent ? 'var(--acc)' : undefined }}>{v}</div>
    </div>
  )
}

function WeightChart({ pts, units, goal }: { pts: { k: string; kg: number; t: number }[]; units: 'imperial' | 'metric'; goal?: number }) {
  const W = 340, H = 190, L = 36, R = 8, T = 10, B = 22
  const conv = (kg: number) => (units === 'imperial' ? kgToLb(kg) : kg)
  const vals = pts.flatMap((p) => [conv(p.kg), conv(p.t)])
  if (goal != null) {
    const g = conv(goal)
    // Only pull the goal into view when it's reasonably close.
    if (Math.abs(g - vals[vals.length - 1]) < 15) vals.push(g)
  }
  let lo = Math.min(...vals), hi = Math.max(...vals)
  const pad = Math.max(1, (hi - lo) * 0.12)
  lo = Math.floor(lo - pad)
  hi = Math.ceil(hi + pad)
  const t0 = parseKey(pts[0].k).getTime(), t1 = parseKey(pts[pts.length - 1].k).getTime()
  const x = (k: string) => L + ((parseKey(k).getTime() - t0) / Math.max(1, t1 - t0)) * (W - L - R)
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => Math.round(v))
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.k).toFixed(1)},${y(conv(p.t)).toFixed(1)}`).join('')
  const [hover, setHover] = useState<number | null>(null)
  const ref = useRef<SVGSVGElement>(null)
  const pick = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect()
    const vx = ((clientX - r.left) / r.width) * W
    let best = 0
    pts.forEach((p, i) => {
      if (Math.abs(x(p.k) - vx) < Math.abs(x(pts[best].k) - vx)) best = i
    })
    setHover(best)
  }
  const h = hover != null ? pts[hover] : null
  const unit = units === 'imperial' ? 'lb' : 'kg'
  return (
    <div style={{ position: 'relative' }}>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label={`Weight trend from ${r1(conv(pts[0].t))} to ${r1(conv(pts[pts.length - 1].t))} ${unit}`}
        style={{ display: 'block', touchAction: 'pan-y' }}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth="1" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--mut)">{v}</text>
          </g>
        ))}
        {goal != null && conv(goal) >= lo && conv(goal) <= hi && (
          <g>
            <line x1={L} x2={W - R} y1={y(conv(goal))} y2={y(conv(goal))} stroke="var(--mut)" strokeDasharray="4 4" strokeWidth="1" />
            <text x={W - R} y={y(conv(goal)) - 4} textAnchor="end" fontSize="11" fill="var(--mut)">goal</text>
          </g>
        )}
        <text x={L} y={H - 4} fontSize="11" fill="var(--mut)">{prettyDay(pts[0].k)}</text>
        <text x={W - R} y={H - 4} fontSize="11" fill="var(--mut)" textAnchor="end">{prettyDay(pts[pts.length - 1].k)}</text>
        {pts.map((p) => (
          <circle key={p.k} cx={x(p.k)} cy={y(conv(p.kg))} r="3" fill="var(--mut)" opacity="0.45" />
        ))}
        <path d={line} fill="none" stroke="var(--grn)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {h && (
          <g>
            <line x1={x(h.k)} x2={x(h.k)} y1={T} y2={H - B} stroke="var(--mut)" strokeWidth="1" />
            <circle cx={x(h.k)} cy={y(conv(h.t))} r="5" fill="var(--grn)" stroke="var(--card)" strokeWidth="2" />
          </g>
        )}
      </svg>
      {h && (
        <div
          className="small"
          style={{
            position: 'absolute', top: 0, left: `${(x(h.k) / W) * 100}%`, transform: `translateX(${x(h.k) > W / 2 ? '-105%' : '5%'})`,
            background: 'var(--ink)', color: 'var(--bg)', padding: '6px 10px', borderRadius: 10, pointerEvents: 'none', whiteSpace: 'nowrap',
          }}
        >
          <b>{prettyDay(h.k)}</b>
          <br />
          {r1(conv(h.kg))} {unit} · trend {r1(conv(h.t))}
        </div>
      )}
    </div>
  )
}

function WeighInList({ units }: { units: 'imperial' | 'metric' }) {
  const weights = useStore((s) => s.weights)
  const setW = useStore((s) => s.setWeight)
  const toast = useToast()
  const [more, setMore] = useState(false)
  const list = Object.entries(weights).sort(([a], [b]) => (a < b ? 1 : -1))
  return (
    <div className="card" style={{ padding: '4px 16px' }}>
      {list.slice(0, more ? 200 : 6).map(([k, kg]) => (
        <div className="item" key={k}>
          <div className="grow t">{prettyDay(k)}</div>
          <div className="k">{fmtWeight(kg, units)}</div>
          <button
            className="icon-btn"
            style={{ width: 36, height: 36 }}
            aria-label={`Delete weigh-in ${prettyDay(k)}`}
            onClick={() => {
              setW(k, null)
              toast('Weigh-in removed', () => setW(k, kg))
            }}
          >
            {Icon.trash}
          </button>
        </div>
      ))}
      {list.length > 6 && (
        <button className="btn plain block" onClick={() => setMore(!more)}>{more ? 'Show less' : `Show all ${list.length}`}</button>
      )}
    </div>
  )
}

export function WeightSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useStore((s) => s.profile)!
  const weights = useStore((s) => s.weights)
  const setW = useStore((s) => s.setWeight)
  const toast = useToast()
  const [day, setDay] = useState(todayKey())
  const [v, setV] = useState<number | ''>('')
  const imp = profile.units === 'imperial'
  return (
    <Sheet open={open} onClose={onClose} title="Log weight">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!v) return
          setW(day, imp ? lbToKg(v) : v)
          toast('Weight saved')
          setV('')
          onClose()
        }}
      >
        <div className="row between card" style={{ padding: 8 }}>
          <button type="button" className="icon-btn" onClick={() => setDay(addDays(day, -1))} aria-label="Earlier day">{Icon.left}</button>
          <b>{prettyDay(day)}</b>
          <button type="button" className="icon-btn" onClick={() => setDay(addDays(day, 1))} disabled={day >= todayKey()} aria-label="Later day">{Icon.right}</button>
        </div>
        <NumInput
          value={v}
          onChange={setV}
          placeholder={String(shownWeight(weights[day] ?? weightOn(day, weights, profile.startWeightKg), profile.units))}
          autoFocus
          style={{ fontSize: 28, minHeight: 64 }}
          aria-label={`Weight in ${imp ? 'pounds' : 'kilograms'}`}
        />
        <p className="small mut" style={{ margin: 0 }}>Weigh in the morning, after the bathroom and before eating, for the steadiest numbers.</p>
        <button className="btn block" disabled={!v}>Save {imp ? 'lb' : 'kg'}</button>
      </form>
    </Sheet>
  )
}
