import { useState } from 'react'
import { calorieGoal, fmtWeight, todayKey } from '../lib/calc'
import { useStore, weightOn } from '../lib/store'
import { Icon, Sheet, useToast } from '../ui'
import { ProfileForm } from './ProfileForm'
import { SyncCard } from './SyncSetup'

export function Me() {
  const profile = useStore((s) => s.profile)!
  const weights = useStore((s) => s.weights)
  const setProfile = useStore((s) => s.setProfile)
  const theme = useStore((s) => s.theme)
  const setTheme = useStore((s) => s.setTheme)
  const usdaKey = useStore((s) => s.usdaKey)
  const set = useStore((s) => s.set)
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [reminders, setReminders] = useState(false)
  const w = weightOn(todayKey(), weights, profile.startWeightKg)

  return (
    <>
      <div className="top">
        <h1>{profile.name || 'Me'}</h1>
      </div>

      <div className="card">
        <div className="row between">
          <div>
            <div className="small mut">Daily goal</div>
            <div className="num" style={{ fontSize: 28, fontWeight: 600 }}>{calorieGoal(profile, w).toLocaleString()} kcal</div>
            <div className="small mut">
              {profile.manualKcal ? 'Set by you' : profile.mode === 'lose' ? `Lose ${profile.ratePerWeekLb} lb/week` : profile.mode === 'gain' ? `Gain ${profile.ratePerWeekLb} lb/week` : 'Maintain'} · {fmtWeight(w, profile.units)}
            </div>
          </div>
          <button className="btn sm ghost" onClick={() => setEditing(true)}>{Icon.edit} Edit</button>
        </div>
      </div>

      <h2 className="section-title">Sync</h2>
      <SyncCard />

      <h2 className="section-title">Appearance</h2>
      <div className="seg">
        {(['system', 'light', 'dark'] as const).map((t) => (
          <button key={t} aria-pressed={theme === t} onClick={() => setTheme(t)}>
            {t === 'system' ? 'Auto' : t === 'light' ? 'Light' : 'Dark'}
          </button>
        ))}
      </div>

      <h2 className="section-title">Reminders</h2>
      <button className="card item" style={{ padding: 16 }} onClick={() => setReminders(true)}>
        <span style={{ width: 24, color: 'var(--acc)' }}>{Icon.bell}</span>
        <div className="grow">
          <div className="t">Set up reminders</div>
          <div className="s">Meal, water and weigh-in nudges on your phone</div>
        </div>
        <span style={{ width: 20 }} className="mut">{Icon.right}</span>
      </button>

      <h2 className="section-title">Install</h2>
      <div className="card small">
        <b style={{ fontWeight: 600 }}>Put Bloom on your home screen</b>
        <p className="mut" style={{ margin: '4px 0 0' }}>
          iPhone: in Safari, tap Share, then “Add to Home Screen”. Android: in Chrome, tap ⋮, then “Add to Home screen”. It opens full screen and works offline.
        </p>
      </div>

      <h2 className="section-title">Food database</h2>
      <div className="card stack small">
        <p className="mut" style={{ margin: 0 }}>
          Search uses USDA FoodData Central and Open Food Facts. The shared USDA key allows about 30 searches an hour; a free personal key from api.data.gov raises that to 1,000.
        </p>
        <input className="input" placeholder="Personal USDA API key (optional)" value={usdaKey} onChange={(e) => set({ usdaKey: e.target.value.trim() })} autoComplete="off" spellCheck={false} />
      </div>

      <button
        className="btn plain block"
        style={{ marginTop: 8 }}
        onClick={() => {
          if (confirm('Erase all data on this phone? Anything already synced stays in GitHub.')) {
            Object.keys(localStorage).filter((k) => k.startsWith('bloom')).forEach((k) => localStorage.removeItem(k))
            location.reload()
          }
        }}
      >
        Erase all data
      </button>
      <p className="small mut center" style={{ margin: '4px 0 0' }}>
        Updated {new Date(__BUILT_AT__).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
      </p>

      <Sheet open={editing} onClose={() => setEditing(false)} title="Your goals" full>
        <ProfileForm
          initial={profile}
          currentWeightKg={w}
          onSave={(p) => {
            setProfile(p)
            setEditing(false)
            toast('Goals updated')
          }}
        />
      </Sheet>
      <Reminders open={reminders} onClose={() => setReminders(false)} />
    </>
  )
}

/* Reminders: a web app can't schedule notifications while closed without a server,
   so we hand the phone's own calendar a set of repeating events with alerts. */
const REM = [
  { id: 'b', label: 'Log breakfast', time: '09:00', on: true },
  { id: 'l', label: 'Log lunch', time: '13:00', on: true },
  { id: 'd', label: 'Log dinner', time: '19:30', on: true },
  { id: 'w1', label: 'Drink water', time: '11:00', on: true },
  { id: 'w2', label: 'Drink water', time: '16:00', on: true },
  { id: 'wt', label: 'Weigh in (weekly)', time: '07:30', on: false, weekly: true },
]

function Reminders({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [items, setItems] = useState(REM)
  const make = () => {
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const day = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
    const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
    const ev = items
      .filter((i) => i.on)
      .map((i) => {
        const [h, m] = i.time.split(':')
        return [
          'BEGIN:VEVENT',
          `UID:bloom-${i.id}-${Date.now()}@bloom`,
          `DTSTAMP:${stamp}`,
          `DTSTART:${day}T${h}${m}00`,
          'DURATION:PT15M',
          `RRULE:FREQ=${i.weekly ? 'WEEKLY' : 'DAILY'}`,
          `SUMMARY:${i.label} 🌱`,
          'DESCRIPTION:Open Bloom to log it.',
          'TRANSP:TRANSPARENT',
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${i.label}`,
          'TRIGGER:PT0M',
          'END:VALARM',
          'END:VEVENT',
        ].join('\r\n')
      })
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bloom//Reminders//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n')
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'bloom-reminders.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  return (
    <Sheet open={open} onClose={onClose} title="Reminders">
      <div className="stack">
        <p className="small mut" style={{ margin: 0 }}>
          Pick your times, then tap the button. Your phone asks to add them to your calendar, and the calendar sends the alerts, even when Bloom is closed.
        </p>
        <div className="card" style={{ padding: '4px 16px' }}>
          {items.map((i, n) => (
            <div className="item" key={i.id}>
              <input
                type="checkbox"
                checked={i.on}
                onChange={(e) => setItems(items.map((x, j) => (j === n ? { ...x, on: e.target.checked } : x)))}
                style={{ width: 22, height: 22, accentColor: 'var(--grn)' }}
                aria-label={i.label}
              />
              <div className="grow t">{i.label}</div>
              <input
                type="time"
                className="input"
                style={{ width: 120, minHeight: 40 }}
                value={i.time}
                onChange={(e) => setItems(items.map((x, j) => (j === n ? { ...x, time: e.target.value } : x)))}
              />
            </div>
          ))}
        </div>
        <button className="btn block" onClick={make} disabled={!items.some((i) => i.on)}>
          {Icon.bell} Add to my calendar
        </button>
      </div>
    </Sheet>
  )
}
