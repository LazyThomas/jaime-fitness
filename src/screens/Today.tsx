import { useState } from 'react'
import { addDays, CARDIO, cardioKcal, prettyDay, r0, todayKey, uid } from '../lib/calc'
import { useDaySummary, streaks, STEP_BASELINE } from '../lib/derived'
import { useStore, type Entry } from '../lib/store'
import { Bar, Check, Icon, NumInput, Ring, Sheet, useToast } from '../ui'
import { AddFood } from './AddFood'
import { FastCard } from './Fast'

export function Today() {
  const [day, setDay] = useState(todayKey())
  const s = useDaySummary(day)
  const profile = useStore((x) => x.profile)!
  const days = useStore((x) => x.days)
  const addEntries = useStore((x) => x.addEntries)
  const [adding, setAdding] = useState(false)
  const [edit, setEdit] = useState<Entry | null>(null)
  const [saveMeal, setSaveMeal] = useState(false)
  const st = streaks(days)
  const over = s.remaining < 0
  const greeting = (() => {
    const h = new Date().getHours()
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  })()

  return (
    <>
      <div className="top">
        <div>
          <div className="small mut">{day === todayKey() ? `${greeting}${profile.name ? `, ${profile.name}` : ''}` : 'Looking back'}</div>
          <h1>{prettyDay(day)}</h1>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {st.current > 0 && (
            <span className="chip" style={{ cursor: 'default' }} title="Days in a row with something logged">
              <span style={{ width: 16, height: 16, display: 'inline-flex', color: 'var(--acc)' }}>{Icon.flame}</span>
              <span className="num">{st.current}</span>
            </span>
          )}
          <button className="icon-btn" onClick={() => setDay(addDays(day, -1))} aria-label="Previous day">{Icon.left}</button>
          <button className="icon-btn" onClick={() => setDay(addDays(day, 1))} aria-label="Next day" disabled={day >= todayKey()} style={{ opacity: day >= todayKey() ? 0.4 : 1 }}>
            {Icon.right}
          </button>
        </div>
      </div>

      {/* calories */}
      <div className="card">
        <div className="row" style={{ gap: 20 }}>
          <Ring value={s.food.kcal} max={s.budget} color={over ? 'var(--acc)' : 'var(--grn)'}>
            <b>{Math.abs(r0(s.remaining)).toLocaleString()}</b>
            <span className="small mut">{over ? 'over' : 'left'}</span>
          </Ring>
          <div className="grow stack" style={{ gap: 8 }}>
            <Line label="Goal" v={s.goal} />
            <Line label="Food" v={-r0(s.food.kcal)} />
            <Line label="Exercise" v={s.exercise} muted={!profile.addBackExercise} />
          </div>
        </div>
        <div className="grid3" style={{ marginTop: 16 }}>
          <Macro label="Protein" v={s.food.p} max={s.macros.p} color="var(--p)" />
          <Macro label="Carbs" v={s.food.c} max={s.macros.c} color="var(--c)" />
          <Macro label="Fat" v={s.food.f} max={s.macros.f} color="var(--f)" />
        </div>
      </div>

      {/* food */}
      <div className="row between">
        <h2 className="section-title">Food</h2>
        {s.day.food.length > 1 && (
          <button className="btn plain sm" onClick={() => setSaveMeal(true)}>Save as meal</button>
        )}
      </div>
      <div className="card" style={{ padding: '4px 16px' }}>
        {s.day.food.length === 0 ? (
          <p className="empty">Nothing logged yet.</p>
        ) : (
          <div className="list">
            {s.day.food.map((e) => (
              <button className="item" key={e.id} onClick={() => setEdit(e)}>
                <div className="grow">
                  <div className="t">{e.name}</div>
                  <div className="s">
                    {e.serving ? `${e.servings !== 1 ? `${e.servings} × ` : ''}${e.serving} · ` : ''}
                    {`P ${r0(e.p * e.servings)} · C ${r0(e.c * e.servings)} · F ${r0(e.f * e.servings)}`}
                  </div>
                </div>
                <div className="k">{r0(e.kcal * e.servings)}</div>
              </button>
            ))}
          </div>
        )}
      </div>
      <button className="btn block" style={{ marginTop: 12 }} onClick={() => setAdding(true)}>
        {Icon.plus} Add food
      </button>

      <h2 className="section-title">Water</h2>
      <WaterCard day={day} cups={s.day.water} goal={profile.waterGoalCups} />

      <h2 className="section-title">Activity</h2>
      <ActivityCard day={day} summary={s} />

      {day === todayKey() && (
        <>
          <h2 className="section-title">Fasting</h2>
          <FastCard compact />
        </>
      )}

      <AddFood open={adding} onClose={() => setAdding(false)} day={day} onAdd={(e) => addEntries(day, e)} />
      <EditEntry day={day} entry={edit} onClose={() => setEdit(null)} />
      <SaveMeal open={saveMeal} onClose={() => setSaveMeal(false)} items={s.day.food} />
    </>
  )
}

function Line({ label, v, muted }: { label: string; v: number; muted?: boolean }) {
  return (
    <div className="row between" style={{ opacity: muted ? 0.45 : 1 }}>
      <span className="mut">{label}</span>
      <span className="num" style={{ fontWeight: 600 }}>
        {v > 0 && label !== 'Goal' ? '+' : ''}
        {v.toLocaleString()}
      </span>
    </div>
  )
}

function Macro({ label, v, max, color }: { label: string; v: number; max: number; color: string }) {
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div className="small">
        <b style={{ fontWeight: 600 }}>{label}</b>
      </div>
      <Bar value={v} max={max} color={color} />
      <div className="small mut num">
        {r0(v)} / {max} g
      </div>
    </div>
  )
}

function WaterCard({ day, cups, goal }: { day: string; cups: number; goal: number }) {
  const patch = useStore((x) => x.patchDay)
  const n = Math.max(goal, cups)
  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 12 }}>
        <div>
          <span className="num" style={{ fontSize: 24, fontWeight: 600, color: 'var(--water)' }}>{cups}</span>
          <span className="mut"> / {goal} cups</span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="icon-btn" aria-label="Remove a cup" onClick={() => patch(day, (d) => ({ ...d, water: Math.max(0, d.water - 1) }))}>{Icon.minus}</button>
          <button className="icon-btn" aria-label="Add a cup" onClick={() => patch(day, (d) => ({ ...d, water: d.water + 1 }))} style={{ color: 'var(--water)' }}>{Icon.plus}</button>
        </div>
      </div>
      <div className="cups">
        {Array.from({ length: n }, (_, i) => (
          <button
            key={i}
            className="cup"
            data-full={i < cups}
            aria-label={`${i + 1} cups`}
            onClick={() => patch(day, (d) => ({ ...d, water: i + 1 === d.water ? i : i + 1 }))}
          />
        ))}
      </div>
    </div>
  )
}

function ActivityCard({ day, summary: s }: { day: string; summary: ReturnType<typeof useDaySummary> }) {
  const patch = useStore((x) => x.patchDay)
  const profile = useStore((x) => x.profile)!
  const [cardio, setCardio] = useState(false)
  const [steps, setSteps] = useState(false)
  const toast = useToast()
  return (
    <div className="card">
      <button className="item" style={{ paddingTop: 0 }} onClick={() => setSteps(true)}>
        <span style={{ width: 24, color: 'var(--grn)' }}>{Icon.run}</span>
        <div className="grow">
          <div className="t">Steps</div>
          <Bar value={s.day.steps} max={profile.stepGoal} color="var(--grn)" />
        </div>
        <div className="k">
          {s.day.steps.toLocaleString()}
          <span className="mut small" style={{ fontWeight: 400 }}> / {profile.stepGoal.toLocaleString()}</span>
        </div>
      </button>
      {s.day.cardio.map((c) => (
        <div className="item" key={c.id}>
          <span style={{ width: 24, color: 'var(--acc)' }}>{Icon.flame}</span>
          <div className="grow">
            <div className="t">{c.label}</div>
            <div className="s">{c.minutes} min</div>
          </div>
          <div className="k">{c.kcal}</div>
          <button
            className="icon-btn"
            style={{ width: 36, height: 36 }}
            aria-label={`Remove ${c.label}`}
            onClick={() => {
              patch(day, (d) => ({ ...d, cardio: d.cardio.filter((x) => x.id !== c.id) }))
              toast(`Removed ${c.label}`, () => patch(day, (d) => ({ ...d, cardio: [...d.cardio, c] })))
            }}
          >
            {Icon.trash}
          </button>
        </div>
      ))}
      <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => setCardio(true)}>
        {Icon.plus} Log cardio
      </button>
      {s.steps > 0 && <p className="small mut" style={{ margin: '8px 0 0' }}>Steps over {STEP_BASELINE.toLocaleString()} add {s.steps} kcal.</p>}
      <CardioSheet open={cardio} onClose={() => setCardio(false)} day={day} weightKg={s.w} />
      <StepsSheet open={steps} onClose={() => setSteps(false)} day={day} current={s.day.steps} />
    </div>
  )
}

function CardioSheet({ open, onClose, day, weightKg }: { open: boolean; onClose: () => void; day: string; weightKg: number }) {
  const patch = useStore((x) => x.patchDay)
  const [kind, setKind] = useState('walk')
  const [min, setMin] = useState<number | ''>(30)
  const [kcalOverride, setKO] = useState<number | ''>('')
  const a = CARDIO.find((c) => c.id === kind)!
  const est = cardioKcal(a.met, Number(min) || 0, weightKg)
  const kcal = kcalOverride === '' ? est : kcalOverride
  return (
    <Sheet open={open} onClose={onClose} title="Log cardio">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          patch(day, (d) => ({ ...d, cardio: [...d.cardio, { id: uid(), kind, label: a.label, minutes: Number(min) || 0, kcal: Number(kcal) || 0 }] }))
          setKO('')
          onClose()
        }}
      >
        <label className="field">
          <span>Activity</span>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
            {CARDIO.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Minutes</span>
          <NumInput value={min} onChange={setMin} inputMode="numeric" />
        </label>
        <label className="field">
          <span>Calories burned (estimate {est}; type your watch's number to override)</span>
          <NumInput value={kcalOverride} onChange={setKO} placeholder={String(est)} inputMode="numeric" />
        </label>
        <button className="btn block" disabled={!min}>Add {kcal} kcal</button>
      </form>
    </Sheet>
  )
}

function StepsSheet({ open, onClose, day, current }: { open: boolean; onClose: () => void; day: string; current: number }) {
  const patch = useStore((x) => x.patchDay)
  const [v, setV] = useState<number | ''>('')
  return (
    <Sheet open={open} onClose={onClose} title="Steps">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          patch(day, (d) => ({ ...d, steps: Number(v) || 0 }))
          setV('')
          onClose()
        }}
      >
        <p className="small mut" style={{ margin: 0 }}>Copy today's total from the Health or Fitness app on your phone.</p>
        <NumInput value={v} onChange={setV} placeholder={current ? String(current) : '0'} inputMode="numeric" autoFocus style={{ fontSize: 28, minHeight: 64 }} />
        <button className="btn block" disabled={v === ''}>Save steps</button>
      </form>
    </Sheet>
  )
}

function EditEntry({ day, entry, onClose }: { day: string; entry: Entry | null; onClose: () => void }) {
  const update = useStore((x) => x.updateEntry)
  const remove = useStore((x) => x.removeEntry)
  const addEntries = useStore((x) => x.addEntries)
  const toast = useToast()
  const [n, setN] = useState<number | ''>(1)
  const [last, setLast] = useState<Entry | null>(null)
  if (entry && entry !== last) {
    setLast(entry)
    setN(entry.servings)
  }
  const e = entry ?? last
  if (!e) return null
  return (
    <Sheet open={!!entry} onClose={onClose} title={e.name}>
      <div className="stack">
        <p className="small mut" style={{ margin: 0 }}>{e.serving ? `1 serving = ${e.serving} · ${r0(e.kcal)} kcal` : `${r0(e.kcal)} kcal`}</p>
        <label className="field">
          <span>Servings</span>
          <NumInput value={n} onChange={setN} />
        </label>
        <button
          className="btn block"
          disabled={!n}
          onClick={() => {
            update(day, e.id, Number(n))
            onClose()
          }}
        >
          Save · {r0(e.kcal * (Number(n) || 0))} kcal
        </button>
        <button
          className="btn ghost block"
          onClick={() => {
            remove(day, e.id)
            onClose()
            const { id: _i, at: _a, ...rest } = e
            toast(`Removed ${e.name}`, () => addEntries(day, [rest]))
          }}
        >
          {Icon.trash} Remove
        </button>
      </div>
    </Sheet>
  )
}

function SaveMeal({ open, onClose, items }: { open: boolean; onClose: () => void; items: Entry[] }) {
  const save = useStore((x) => x.saveMeal)
  const toast = useToast()
  const [name, setName] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setSel(new Set(items.map((x) => x.id)))
  }
  return (
    <Sheet open={open} onClose={onClose} title="Save as meal">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          save({ id: uid(), name: name.trim(), items: items.filter((x) => sel.has(x.id)) })
          toast(`Saved “${name.trim()}”`)
          setName('')
          onClose()
        }}
      >
        <label className="field">
          <span>Meal name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Usual breakfast" />
        </label>
        <div className="card" style={{ padding: '4px 16px' }}>
          {items.map((x) => (
            <button
              type="button"
              key={x.id}
              className="item"
              onClick={() => {
                const s = new Set(sel)
                if (s.has(x.id)) s.delete(x.id)
                else s.add(x.id)
                setSel(s)
              }}
            >
              <Check on={sel.has(x.id)} />
              <div className="grow t">{x.name}</div>
              <div className="k">{r0(x.kcal * x.servings)}</div>
            </button>
          ))}
        </div>
        <button className="btn block" disabled={!name.trim() || !sel.size}>Save meal</button>
      </form>
    </Sheet>
  )
}
