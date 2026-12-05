import { useCallback, useEffect, useRef, useState } from 'react'
import { lookupBarcode, searchFoods, searchLocal } from '../lib/foodApi'
import { useStore, totals, type Entry, type Food } from '../lib/store'
import { addDays, prettyDay, r0, r1, uid } from '../lib/calc'
import { Scanner } from './Scanner'
import { Icon, NumInput, Sheet, useToast, Check } from '../ui'

type Tab = 'search' | 'scan' | 'quick' | 'mine' | 'copy'
type NewEntry = Omit<Entry, 'id' | 'at'>

export const toEntry = (f: Food, servings: number): NewEntry => ({
  name: f.name,
  brand: f.brand,
  serving: f.serving,
  servings,
  kcal: f.kcal,
  p: f.p,
  c: f.c,
  f: f.f,
})

/** The "add food" sheet. `onAdd` decides where items go (today's log or the meal plan). */
export function AddFood({ open, onClose, day, onAdd, allowCopy = true }: { open: boolean; onClose: () => void; day: string; onAdd: (e: NewEntry[]) => void; allowCopy?: boolean }) {
  const [tab, setTab] = useState<Tab>('search')
  const [pick, setPick] = useState<Food | null>(null)
  const [newFood, setNewFood] = useState<Partial<Food> | null>(null)
  const toast = useToast()
  useEffect(() => {
    if (open) setTab('search')
  }, [open])

  const add = (e: NewEntry[], label: string) => {
    onAdd(e)
    toast(label)
  }

  return (
    <>
      <Sheet open={open} onClose={onClose} title={`Add food · ${prettyDay(day)}`} full>
        <div className="chips" style={{ marginBottom: 14 }} role="tablist">
          {(
            [
              ['search', 'Search', Icon.search],
              ['scan', 'Scan', Icon.scan],
              ['quick', 'Quick add', Icon.bolt],
              ['mine', 'My foods & meals', Icon.bookmark],
              ...(allowCopy ? [['copy', 'Copy a day', Icon.copy]] : []),
            ] as [Tab, string, React.ReactNode][]
          ).map(([id, label, ic]) => (
            <button key={id} className="chip" role="tab" aria-pressed={tab === id} onClick={() => setTab(id)}>
              <span style={{ width: 16, height: 16, display: 'inline-flex' }}>{ic}</span>
              {label}
            </button>
          ))}
        </div>
        {tab === 'search' && <SearchTab onPick={setPick} onCreate={(name) => setNewFood({ name })} />}
        {tab === 'scan' && open && <ScanTab onPick={setPick} onMissing={(barcode) => setNewFood({ barcode })} />}
        {tab === 'quick' && (
          <QuickAdd
            onAdd={(e) => {
              add([e], `Added ${r0(e.kcal)} kcal`)
              onClose()
            }}
          />
        )}
        {tab === 'mine' && <MineTab onPick={setPick} onNew={() => setNewFood({})} onMeal={(items, name) => add(items.map(({ id: _i, at: _a, ...x }) => x), `Added ${name}`)} />}
        {tab === 'copy' && <CopyTab day={day} onCopy={(items) => { add(items, `Copied ${items.length} item${items.length === 1 ? '' : 's'}`); onClose() }} />}
      </Sheet>
      <ServingSheet
        food={pick}
        onClose={() => setPick(null)}
        onAdd={(e) => {
          add([e], `Added ${e.name}`)
          setPick(null)
        }}
      />
      <FoodEditor
        initial={newFood}
        onClose={() => setNewFood(null)}
        onSaved={(f) => {
          setNewFood(null)
          setPick(f)
        }}
      />
    </>
  )
}

/* ---------------- search ---------------- */
function SearchTab({ onPick, onCreate }: { onPick: (f: Food) => void; onCreate: (name: string) => void }) {
  const [q, setQ] = useState('')
  const [remote, setRemote] = useState<Food[]>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string>()
  const custom = useStore((s) => s.customFoods)
  const key = useStore((s) => s.usdaKey)
  const local = q.trim().length >= 2 ? searchLocal(q, custom) : []
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const t = q.trim()
    setNote(undefined)
    if (t.length < 3) {
      setRemote([])
      setBusy(false)
      return
    }
    const ac = new AbortController()
    setBusy(true)
    const id = setTimeout(async () => {
      try {
        const r = await searchFoods(t, key, ac.signal)
        setRemote(r.foods)
        setNote(r.note)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setNote("Couldn't reach the food database. Check your connection.")
      } finally {
        if (!ac.signal.aborted) setBusy(false)
      }
    }, 400)
    return () => {
      clearTimeout(id)
      ac.abort()
    }
  }, [q, key])

  const localIds = new Set(local.map((f) => f.name.toLowerCase()))
  return (
    <div className="stack">
      <input
        ref={inputRef}
        className="input"
        type="search"
        placeholder="Search foods, e.g. greek yogurt"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
        enterKeyHint="search"
      />
      {q.trim().length < 2 && <p className="empty">Search everyday foods and packaged products.</p>}
      {(local.length > 0 || remote.length > 0) && (
        <div className="card" style={{ padding: '4px 16px' }}>
          <div className="list">
            {local.map((f) => <FoodRow key={f.id} f={f} onClick={() => onPick(f)} />)}
            {remote.filter((f) => !localIds.has(f.name.toLowerCase())).map((f) => <FoodRow key={f.id} f={f} onClick={() => onPick(f)} />)}
          </div>
        </div>
      )}
      {busy && <p className="small mut center">Searching…</p>}
      {note && <p className="small mut center">{note}</p>}
      {q.trim().length >= 3 && !busy && (
        <button className="btn ghost" onClick={() => onCreate(q.trim())}>
          Can't find it? Create “{q.trim()}”
        </button>
      )}
    </div>
  )
}

export function FoodRow({ f, onClick, right }: { f: Food; onClick?: () => void; right?: React.ReactNode }) {
  return (
    <button className="item" onClick={onClick}>
      <div className="grow">
        <div className="t">{f.name}</div>
        <div className="s">
          {[f.brand, f.serving].filter(Boolean).join(' · ')}
          {f.source === 'custom' ? ' · mine' : ''}
        </div>
      </div>
      {right ?? <div className="k">{r0(f.kcal)}</div>}
    </button>
  )
}

/* ---------------- serving picker ---------------- */
export function ServingSheet({ food, onClose, onAdd, cta = 'Add' }: { food: Food | null; onClose: () => void; onAdd: (e: NewEntry) => void; cta?: string }) {
  const [n, setN] = useState<number | ''>(1)
  const [mode, setMode] = useState<'serv' | 'g'>('serv')
  const [g, setG] = useState<number | ''>('')
  const last = useRef<Food | null>(null)
  if (food) last.current = food
  const f = food ?? last.current
  useEffect(() => {
    if (food) {
      setN(1)
      setMode('serv')
      setG(food.grams ?? '')
    }
  }, [food])
  if (!f) return null
  const servings = mode === 'g' && f.grams ? (Number(g) || 0) / f.grams : Number(n) || 0
  return (
    <Sheet open={!!food} onClose={onClose} title={f.name}>
      <div className="stack">
        <p className="mut small" style={{ margin: 0 }}>{[f.brand, `1 serving = ${f.serving}`].filter(Boolean).join(' · ')}</p>
        {f.grams ? (
          <div className="seg">
            <button aria-pressed={mode === 'serv'} onClick={() => setMode('serv')}>Servings</button>
            <button aria-pressed={mode === 'g'} onClick={() => setMode('g')}>Grams</button>
          </div>
        ) : null}
        {mode === 'serv' ? (
          <>
            <NumInput value={n} onChange={setN} aria-label="Servings" />
            <div className="chips">
              {[0.5, 1, 1.5, 2, 3].map((x) => (
                <button key={x} className="chip" aria-pressed={n === x} onClick={() => setN(x)}>
                  {x}
                </button>
              ))}
            </div>
          </>
        ) : (
          <NumInput value={g} onChange={setG} aria-label="Grams" placeholder="grams" />
        )}
        <div className="card grid3 center" style={{ gridTemplateColumns: 'repeat(4,1fr)', padding: 12 }}>
          <Stat label="kcal" v={r0(f.kcal * servings)} />
          <Stat label="protein" v={`${r0(f.p * servings)}g`} color="var(--p)" />
          <Stat label="carbs" v={`${r0(f.c * servings)}g`} color="var(--c)" />
          <Stat label="fat" v={`${r0(f.f * servings)}g`} color="var(--f)" />
        </div>
        <button className="btn block" disabled={servings <= 0} onClick={() => onAdd(toEntry(f, r1(servings * 100) / 100))}>
          {cta}
        </button>
      </div>
    </Sheet>
  )
}

function Stat({ label, v, color }: { label: string; v: React.ReactNode; color?: string }) {
  return (
    <div>
      <div className="num" style={{ fontSize: 20, fontWeight: 600, color }}>{v}</div>
      <div className="small mut">{label}</div>
    </div>
  )
}

/* ---------------- scan ---------------- */
function ScanTab({ onPick, onMissing }: { onPick: (f: Food) => void; onMissing: (code: string) => void }) {
  const [state, setState] = useState<'scan' | 'look' | 'miss' | 'err'>('scan')
  const [code, setCode] = useState('')
  const custom = useStore((s) => s.customFoods)
  const onCode = useCallback(
    async (c: string) => {
      setCode(c)
      const mine = custom.find((f) => f.barcode === c)
      if (mine) return onPick(mine)
      setState('look')
      try {
        const f = await lookupBarcode(c)
        if (f) {
          setState('scan')
          onPick(f)
        } else setState('miss')
      } catch {
        setState('err')
      }
    },
    [custom, onPick],
  )
  if (state === 'scan') return <Scanner key={code} onCode={onCode} />
  return (
    <div className="stack center">
      {state === 'look' && <p className="empty">Looking up {code}…</p>}
      {state === 'miss' && (
        <>
          <p className="empty">No match for barcode {code}. Add it once from the label and it'll scan next time.</p>
          <button className="btn" onClick={() => onMissing(code)}>Add from label</button>
        </>
      )}
      {state === 'err' && <p className="empty">Couldn't reach the food database. Check your connection.</p>}
      {state !== 'look' && (
        <button className="btn ghost" onClick={() => setState('scan')}>Scan again</button>
      )}
    </div>
  )
}

/* ---------------- quick add ---------------- */
function QuickAdd({ onAdd }: { onAdd: (e: NewEntry) => void }) {
  const [kcal, setK] = useState<number | ''>('')
  const [p, setP] = useState<number | ''>('')
  const [c, setC] = useState<number | ''>('')
  const [f, setF] = useState<number | ''>('')
  const [name, setName] = useState('')
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!kcal) return
        onAdd({ name: name.trim() || 'Quick add', serving: '', servings: 1, kcal: Number(kcal), p: Number(p) || 0, c: Number(c) || 0, f: Number(f) || 0 })
      }}
    >
      <label className="field">
        <span>Calories</span>
        <NumInput value={kcal} onChange={setK} autoFocus placeholder="0" style={{ fontSize: 28, minHeight: 64 }} />
      </label>
      <div className="grid3">
        <label className="field"><span>Protein g</span><NumInput value={p} onChange={setP} /></label>
        <label className="field"><span>Carbs g</span><NumInput value={c} onChange={setC} /></label>
        <label className="field"><span>Fat g</span><NumInput value={f} onChange={setF} /></label>
      </div>
      <label className="field">
        <span>Note (optional)</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lunch out" />
      </label>
      <button className="btn block" disabled={!kcal}>Add</button>
    </form>
  )
}

/* ---------------- my foods and saved meals ---------------- */
function MineTab({ onPick, onNew, onMeal }: { onPick: (f: Food) => void; onNew: () => void; onMeal: (items: Entry[], name: string) => void }) {
  const foods = useStore((s) => s.customFoods)
  const meals = useStore((s) => s.meals)
  return (
    <div className="stack">
      <div className="row between">
        <h3>Saved meals</h3>
      </div>
      {meals.length === 0 ? (
        <p className="small mut" style={{ margin: 0 }}>Save a group of foods as a meal from the Today screen (“Save as meal”), then add it here in one tap.</p>
      ) : (
        <div className="card" style={{ padding: '4px 16px' }}>
          {meals.map((m) => {
            const t = totals(m.items)
            return (
              <button className="item" key={m.id} onClick={() => onMeal(m.items, m.name)}>
                <div className="grow">
                  <div className="t">{m.name}</div>
                  <div className="s">{m.items.map((x) => x.name).join(', ')}</div>
                </div>
                <div className="k">{r0(t.kcal)}</div>
                <span style={{ width: 22, color: 'var(--grn)' }}>{Icon.plus}</span>
              </button>
            )
          })}
        </div>
      )}
      <div className="row between" style={{ marginTop: 8 }}>
        <h3>My foods</h3>
        <button className="btn sm ghost" onClick={onNew}>{Icon.plus} New food</button>
      </div>
      {foods.length === 0 ? (
        <p className="small mut" style={{ margin: 0 }}>Foods you create (homemade dishes, things the database doesn't have) show up here and in search.</p>
      ) : (
        <div className="card" style={{ padding: '4px 16px' }}>
          {foods.map((f) => <FoodRow key={f.id} f={f} onClick={() => onPick(f)} />)}
        </div>
      )}
    </div>
  )
}

export function FoodEditor({ initial, onClose, onSaved }: { initial: Partial<Food> | null; onClose: () => void; onSaved: (f: Food) => void }) {
  const save = useStore((s) => s.saveFood)
  const del = useStore((s) => s.deleteFood)
  const [d, setD] = useState<Partial<Food>>({})
  useEffect(() => {
    if (initial) setD({ serving: '1 serving', ...initial })
  }, [initial])
  const set = (x: Partial<Food>) => setD((o) => ({ ...o, ...x }))
  const ok = !!d.name?.trim() && d.kcal != null && (d.kcal as number) >= 0
  return (
    <Sheet open={!!initial} onClose={onClose} title={initial?.id ? 'Edit food' : 'New food'}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!ok) return
          const f: Food = {
            id: d.id ?? `custom-${uid()}`,
            name: d.name!.trim(),
            brand: d.brand?.trim() || undefined,
            serving: d.serving?.trim() || '1 serving',
            kcal: Number(d.kcal) || 0,
            p: Number(d.p) || 0,
            c: Number(d.c) || 0,
            f: Number(d.f) || 0,
            source: 'custom',
            barcode: d.barcode,
          }
          save(f)
          onSaved(f)
        }}
      >
        <label className="field"><span>Name</span><input className="input" value={d.name ?? ''} onChange={(e) => set({ name: e.target.value })} autoFocus={!initial?.name} /></label>
        <div className="grid2">
          <label className="field"><span>Brand (optional)</span><input className="input" value={d.brand ?? ''} onChange={(e) => set({ brand: e.target.value })} /></label>
          <label className="field"><span>Serving size</span><input className="input" value={d.serving ?? ''} onChange={(e) => set({ serving: e.target.value })} placeholder="1 cup" /></label>
        </div>
        <label className="field"><span>Calories per serving</span><NumInput value={(d.kcal as number) ?? ''} onChange={(n) => set({ kcal: n === '' ? undefined : n })} /></label>
        <div className="grid3">
          <label className="field"><span>Protein g</span><NumInput value={(d.p as number) ?? ''} onChange={(n) => set({ p: n === '' ? undefined : n })} /></label>
          <label className="field"><span>Carbs g</span><NumInput value={(d.c as number) ?? ''} onChange={(n) => set({ c: n === '' ? undefined : n })} /></label>
          <label className="field"><span>Fat g</span><NumInput value={(d.f as number) ?? ''} onChange={(n) => set({ f: n === '' ? undefined : n })} /></label>
        </div>
        {d.barcode && <p className="small mut" style={{ margin: 0 }}>Barcode {d.barcode} will be linked to this food.</p>}
        <button className="btn block" disabled={!ok}>Save food</button>
        {initial?.id && (
          <button
            type="button"
            className="btn plain"
            onClick={() => {
              del(initial.id!)
              onClose()
            }}
          >
            Delete food
          </button>
        )}
      </form>
    </Sheet>
  )
}

/* ---------------- copy from an earlier day ---------------- */
function CopyTab({ day, onCopy }: { day: string; onCopy: (e: NewEntry[]) => void }) {
  const days = useStore((s) => s.days)
  const [from, setFrom] = useState(addDays(day, -1))
  const [sel, setSel] = useState<Set<string>>(new Set())
  const items = days[from]?.food ?? []
  useEffect(() => {
    setSel(new Set((days[from]?.food ?? []).map((x) => x.id)))
  }, [from, days])
  const recent = Object.keys(days)
    .filter((k) => k < day && days[k].food.length)
    .sort()
    .reverse()
    .slice(0, 10)
  return (
    <div className="stack">
      <div className="row between card" style={{ padding: 8 }}>
        <button className="icon-btn" onClick={() => setFrom(addDays(from, -1))} aria-label="Earlier day">{Icon.left}</button>
        <b>{prettyDay(from)}</b>
        <button className="icon-btn" onClick={() => setFrom(addDays(from, 1))} disabled={addDays(from, 1) >= day} aria-label="Later day">{Icon.right}</button>
      </div>
      {recent.length > 0 && (
        <div className="chips">
          {recent.map((k) => (
            <button key={k} className="chip" aria-pressed={k === from} onClick={() => setFrom(k)}>{prettyDay(k)}</button>
          ))}
        </div>
      )}
      {items.length === 0 ? (
        <p className="empty">Nothing logged on {prettyDay(from)}.</p>
      ) : (
        <>
          <div className="card" style={{ padding: '4px 16px' }}>
            {items.map((x) => (
              <button
                key={x.id}
                className="item"
                onClick={() => {
                  const n = new Set(sel)
                  if (n.has(x.id)) n.delete(x.id)
                  else n.add(x.id)
                  setSel(n)
                }}
              >
                <Check on={sel.has(x.id)} />
                <div className="grow">
                  <div className="t">{x.name}</div>
                  <div className="s">{x.servings !== 1 ? `${x.servings} × ` : ''}{x.serving}</div>
                </div>
                <div className="k">{r0(x.kcal * x.servings)}</div>
              </button>
            ))}
          </div>
          <button className="btn block" disabled={!sel.size} onClick={() => onCopy(items.filter((x) => sel.has(x.id)).map(({ id: _i, at: _a, ...x }) => x))}>
            Copy {sel.size} to {prettyDay(day)}
          </button>
        </>
      )}
    </div>
  )
}
