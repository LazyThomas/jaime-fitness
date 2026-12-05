import { useState } from 'react'
import { ACTIVITY, calorieGoal, kgToLb, lbToKg, macroGrams, r1, type Activity, type Profile } from '../lib/calc'
import { NumInput } from '../ui'

export const MACRO_PRESETS = [
  { id: 'bal', label: 'Balanced', m: { p: 30, c: 40, f: 30 } },
  { id: 'pro', label: 'High protein', m: { p: 40, c: 30, f: 30 } },
  { id: 'low', label: 'Lower carb', m: { p: 35, c: 25, f: 40 } },
]

export const DEFAULT_PROFILE: Profile = {
  name: '',
  sex: 'female',
  age: 35,
  heightCm: 165,
  startWeightKg: 70,
  activity: 'light',
  mode: 'lose',
  ratePerWeekLb: 1,
  macros: { p: 30, c: 40, f: 30 },
  waterGoalCups: 8,
  stepGoal: 8000,
  addBackExercise: true,
  units: 'imperial',
}

export function ProfileForm({
  initial,
  currentWeightKg,
  onSave,
  saveLabel = 'Save',
}: {
  initial: Profile
  currentWeightKg?: number
  onSave: (p: Profile, weightKg: number) => void
  saveLabel?: string
}) {
  const [p, setP] = useState<Profile>(initial)
  const imp = p.units === 'imperial'
  const totalIn = p.heightCm / 2.54
  const [ft, setFt] = useState<number | ''>(Math.floor(totalIn / 12))
  const [inch, setInch] = useState<number | ''>(Math.round(totalIn % 12))
  const [wt, setWt] = useState<number | ''>(r1(imp ? kgToLb(currentWeightKg ?? p.startWeightKg) : currentWeightKg ?? p.startWeightKg))
  const [gw, setGw] = useState<number | ''>(p.goalWeightKg ? r1(imp ? kgToLb(p.goalWeightKg) : p.goalWeightKg) : '')
  const [cm, setCm] = useState<number | ''>(Math.round(p.heightCm))
  const up = (x: Partial<Profile>) => setP((o) => ({ ...o, ...x }))

  const heightCm = imp ? ((Number(ft) || 0) * 12 + (Number(inch) || 0)) * 2.54 : Number(cm) || 0
  const weightKg = imp ? lbToKg(Number(wt) || 0) : Number(wt) || 0
  const goalKg = gw === '' ? undefined : imp ? lbToKg(gw) : gw
  const merged: Profile = { ...p, heightCm, goalWeightKg: goalKg, startWeightKg: currentWeightKg ? p.startWeightKg : weightKg }
  const valid = heightCm > 100 && weightKg > 30 && p.age >= 13 && p.age < 100
  const kcal = valid ? calorieGoal(merged, weightKg) : 0
  const g = macroGrams(kcal, p.macros)
  const macroSum = p.macros.p + p.macros.c + p.macros.f

  const switchUnits = (u: Profile['units']) => {
    if (u === p.units) return
    if (u === 'metric') {
      setCm(Math.round(heightCm))
      setWt(wt === '' ? '' : r1(lbToKg(wt)))
      setGw(gw === '' ? '' : r1(lbToKg(gw)))
    } else {
      const t = heightCm / 2.54
      setFt(Math.floor(t / 12))
      setInch(Math.round(t % 12))
      setWt(wt === '' ? '' : r1(kgToLb(wt)))
      setGw(gw === '' ? '' : r1(kgToLb(gw)))
    }
    up({ units: u })
  }

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid && macroSum === 100) onSave(merged, weightKg)
      }}
    >
      <label className="field">
        <span>Your first name</span>
        <input className="input" value={p.name} onChange={(e) => up({ name: e.target.value })} placeholder="Jaime" autoComplete="given-name" />
      </label>

      <div className="field">
        <span>Units</span>
        <div className="seg">
          <button type="button" aria-pressed={imp} onClick={() => switchUnits('imperial')}>lb / ft</button>
          <button type="button" aria-pressed={!imp} onClick={() => switchUnits('metric')}>kg / cm</button>
        </div>
      </div>

      <div className="field">
        <span>Sex (for the calorie formula)</span>
        <div className="seg">
          <button type="button" aria-pressed={p.sex === 'female'} onClick={() => up({ sex: 'female' })}>Female</button>
          <button type="button" aria-pressed={p.sex === 'male'} onClick={() => up({ sex: 'male' })}>Male</button>
        </div>
      </div>

      <div className="grid2">
        <label className="field">
          <span>Age</span>
          <NumInput value={p.age} onChange={(n) => up({ age: Number(n) || 0 })} inputMode="numeric" />
        </label>
        {imp ? (
          <div className="field">
            <span>Height</span>
            <div className="row" style={{ gap: 8 }}>
              <NumInput value={ft} onChange={setFt} aria-label="Feet" placeholder="ft" />
              <NumInput value={inch} onChange={setInch} aria-label="Inches" placeholder="in" />
            </div>
          </div>
        ) : (
          <label className="field">
            <span>Height (cm)</span>
            <NumInput value={cm} onChange={setCm} />
          </label>
        )}
      </div>

      <div className="grid2">
        <label className="field">
          <span>{currentWeightKg ? 'Current weight' : 'Weight'} ({imp ? 'lb' : 'kg'})</span>
          <NumInput value={wt} onChange={setWt} disabled={!!currentWeightKg} />
        </label>
        <label className="field">
          <span>Goal weight (optional)</span>
          <NumInput value={gw} onChange={setGw} />
        </label>
      </div>
      {currentWeightKg ? <p className="small mut" style={{ margin: '-4px 0 0' }}>Current weight comes from your weight log on the Progress tab.</p> : null}

      <label className="field">
        <span>Daily activity (not counting workouts)</span>
        <select className="input" value={p.activity} onChange={(e) => up({ activity: e.target.value as Activity })}>
          {Object.entries(ACTIVITY).map(([k, a]) => (
            <option key={k} value={k}>
              {a.label}: {a.hint}
            </option>
          ))}
        </select>
      </label>

      <div className="field">
        <span>Goal</span>
        <div className="seg">
          {(['lose', 'keep', 'gain'] as const).map((m) => (
            <button type="button" key={m} aria-pressed={p.mode === m} onClick={() => up({ mode: m })}>
              {m === 'lose' ? 'Lose' : m === 'keep' ? 'Maintain' : 'Gain'}
            </button>
          ))}
        </div>
      </div>
      {p.mode !== 'keep' && (
        <div className="field">
          <span>Pace per week</span>
          <div className="seg">
            {[0.5, 1, 1.5, 2].filter((x) => p.mode === 'lose' || x <= 1).map((x) => (
              <button type="button" key={x} aria-pressed={p.ratePerWeekLb === x} onClick={() => up({ ratePerWeekLb: x })}>
                {imp ? `${x} lb` : `${r1(x * 0.4536)} kg`}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="field">
        <span>Macro split</span>
        <div className="chips">
          {MACRO_PRESETS.map((m) => (
            <button
              type="button"
              className="chip"
              key={m.id}
              aria-pressed={m.m.p === p.macros.p && m.m.c === p.macros.c && m.m.f === p.macros.f}
              onClick={() => up({ macros: m.m })}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="grid3" style={{ marginTop: 6 }}>
          {(['p', 'c', 'f'] as const).map((k) => (
            <label className="field" key={k}>
              <span>{k === 'p' ? 'Protein %' : k === 'c' ? 'Carbs %' : 'Fat %'}</span>
              <NumInput value={p.macros[k]} onChange={(n) => up({ macros: { ...p.macros, [k]: Number(n) || 0 } })} inputMode="numeric" />
            </label>
          ))}
        </div>
        {macroSum !== 100 && <p className="small" style={{ color: 'var(--acc)', margin: 0 }}>These add up to {macroSum}%. Make them total 100%.</p>}
      </div>

      <div className="grid2">
        <label className="field">
          <span>Water goal (cups)</span>
          <NumInput value={p.waterGoalCups} onChange={(n) => up({ waterGoalCups: Number(n) || 0 })} inputMode="numeric" />
        </label>
        <label className="field">
          <span>Step goal</span>
          <NumInput value={p.stepGoal} onChange={(n) => up({ stepGoal: Number(n) || 0 })} inputMode="numeric" />
        </label>
      </div>

      <label className="row card" style={{ padding: 12, cursor: 'pointer' }}>
        <input type="checkbox" checked={p.addBackExercise} onChange={(e) => up({ addBackExercise: e.target.checked })} style={{ width: 22, height: 22, accentColor: 'var(--grn)' }} />
        <span className="grow">
          <b style={{ fontWeight: 600 }}>Add exercise calories back</b>
          <br />
          <span className="small mut">Cardio and steps over 5,000 raise the day's budget.</span>
        </span>
      </label>

      {valid && (
        <div className="card center" style={{ background: 'var(--card2)' }}>
          <div className="small mut">Daily calorie goal</div>
          <div className="num" style={{ fontSize: 40, fontWeight: 600 }}>{kcal.toLocaleString()}</div>
          <div className="small mut">
            Protein {g.p} g · Carbs {g.c} g · Fat {g.f} g
          </div>
        </div>
      )}
      <button className="btn block" disabled={!valid || macroSum !== 100}>{saveLabel}</button>
    </form>
  )
}
