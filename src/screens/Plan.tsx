import { useState } from 'react'
import { addDays, prettyDay, r0, r1, todayKey, uid, calorieGoal } from '../lib/calc'
import { totals, useStore, weightOn } from '../lib/store'
import { Check, Icon, useToast } from '../ui'
import { AddFood } from './AddFood'

export function Plan() {
  const [tab, setTab] = useState<'plan' | 'grocery'>('plan')
  return (
    <>
      <div className="top">
        <h1>Plan</h1>
      </div>
      <div className="seg" style={{ marginBottom: 12 }}>
        <button aria-pressed={tab === 'plan'} onClick={() => setTab('plan')}>Meal plan</button>
        <button aria-pressed={tab === 'grocery'} onClick={() => setTab('grocery')}>Grocery list</button>
      </div>
      {tab === 'plan' ? <MealPlan /> : <GroceryList />}
    </>
  )
}

function MealPlan() {
  const plan = useStore((s) => s.plan)
  const profile = useStore((s) => s.profile)!
  const weights = useStore((s) => s.weights)
  const addPlan = useStore((s) => s.addPlan)
  const removePlan = useStore((s) => s.removePlan)
  const addEntries = useStore((s) => s.addEntries)
  const toast = useToast()
  const [adding, setAdding] = useState<string | null>(null)
  const t = todayKey()
  const week = Array.from({ length: 7 }, (_, i) => addDays(t, i))
  const goal = calorieGoal(profile, weightOn(t, weights, profile.startWeightKg))

  return (
    <div className="stack">
      {week.map((k) => {
        const items = plan[k] ?? []
        const tot = totals(items)
        return (
          <div className="card" key={k}>
            <div className="row between">
              <div>
                <h3>{prettyDay(k)}</h3>
                <div className="small mut num">
                  {items.length ? `${r0(tot.kcal)} of ${goal} kcal · P ${r0(tot.p)} C ${r0(tot.c)} F ${r0(tot.f)}` : 'Nothing planned'}
                </div>
              </div>
              <button className="icon-btn" aria-label={`Add to ${prettyDay(k)}`} onClick={() => setAdding(k)}>{Icon.plus}</button>
            </div>
            {items.length > 0 && (
              <div className="list" style={{ marginTop: 6 }}>
                {items.map((e) => (
                  <div className="item" key={e.id}>
                    <div className="grow">
                      <div className="t">{e.name}</div>
                      <div className="s">{e.servings !== 1 ? `${e.servings} × ` : ''}{e.serving}</div>
                    </div>
                    <div className="k">{r0(e.kcal * e.servings)}</div>
                    <button className="icon-btn" style={{ width: 36, height: 36 }} aria-label={`Remove ${e.name}`} onClick={() => removePlan(k, e.id)}>{Icon.trash}</button>
                  </div>
                ))}
                {k === t && (
                  <button
                    className="btn ghost block"
                    style={{ marginTop: 8 }}
                    onClick={() => {
                      addEntries(k, items.map(({ id: _i, at: _a, ...x }) => x))
                      toast(`Logged ${items.length} planned item${items.length === 1 ? '' : 's'} to today`)
                    }}
                  >
                    {Icon.check} Log today's plan
                  </button>
                )}
              </div>
            )}
          </div>
        )
      })}
      <AddFood open={!!adding} onClose={() => setAdding(null)} day={adding ?? t} allowCopy={false} onAdd={(e) => adding && addPlan(adding, e)} />
    </div>
  )
}

function GroceryList() {
  const plan = useStore((s) => s.plan)
  const grocery = useStore((s) => s.grocery)
  const setG = useStore((s) => s.setGrocery)
  const toast = useToast()
  const [text, setText] = useState('')
  const t = todayKey()

  const build = () => {
    const agg = new Map<string, { name: string; serving: string; n: number }>()
    for (let i = 0; i < 7; i++) {
      for (const e of plan[addDays(t, i)] ?? []) {
        if (!e.serving) continue
        const key = `${e.name}|${e.serving}`
        const a = agg.get(key) ?? { name: e.name, serving: e.serving, n: 0 }
        a.n += e.servings
        agg.set(key, a)
      }
    }
    if (!agg.size) return toast('Add foods to the meal plan first')
    const fromPlan = [...agg.values()].map((a) => ({ id: uid(), text: `${a.name} (${r1(a.n)} × ${a.serving})`, done: false }))
    const keep = grocery.filter((g) => !g.text.match(/\(\d+(\.\d+)? × /))
    setG([...fromPlan, ...keep])
    toast(`Added ${fromPlan.length} items from the plan`)
  }

  const done = grocery.filter((g) => g.done).length
  return (
    <div className="stack">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          setG([...grocery, { id: uid(), text: text.trim(), done: false }])
          setText('')
        }}
      >
        <input className="input" placeholder="Add an item" value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="done" />
        <button className="btn" disabled={!text.trim()} aria-label="Add item">{Icon.plus}</button>
      </form>
      <button className="btn ghost block" onClick={build}>{Icon.cart} Build from this week's plan</button>
      {grocery.length === 0 ? (
        <p className="empty">Your list is empty.</p>
      ) : (
        <div className="card" style={{ padding: '4px 16px' }}>
          {[...grocery.filter((g) => !g.done), ...grocery.filter((g) => g.done)].map((g) => (
            <button key={g.id} className="item" onClick={() => setG(grocery.map((x) => (x.id === g.id ? { ...x, done: !x.done } : x)))}>
              <Check on={g.done} />
              <div className="grow t" style={{ textDecoration: g.done ? 'line-through' : undefined, color: g.done ? 'var(--mut)' : undefined, whiteSpace: 'normal' }}>{g.text}</div>
            </button>
          ))}
        </div>
      )}
      {done > 0 && (
        <button
          className="btn plain"
          onClick={() => {
            const prev = grocery
            setG(grocery.filter((g) => !g.done))
            toast(`Cleared ${done} item${done === 1 ? '' : 's'}`, () => setG(prev))
          }}
        >
          Clear checked items
        </button>
      )}
    </div>
  )
}
