import { useEffect, useState } from 'react'
import { todayKey } from './lib/calc'
import { useStore } from './lib/store'
import { Icon, ToastHost } from './ui'
import { Today } from './screens/Today'
import { Progress } from './screens/Progress'
import { Plan } from './screens/Plan'
import { FastScreen } from './screens/Fast'
import { Me } from './screens/Me'
import { DEFAULT_PROFILE, ProfileForm } from './screens/ProfileForm'
import { SyncSheet } from './screens/SyncSetup'

type Tab = 'today' | 'progress' | 'plan' | 'fast' | 'me'
const TABS: [Tab, string, React.ReactNode][] = [
  ['today', 'Today', Icon.today],
  ['progress', 'Progress', Icon.progress],
  ['plan', 'Plan', Icon.plan],
  ['fast', 'Fasting', Icon.fast],
  ['me', 'Me', Icon.me],
]

function useTheme() {
  const theme = useStore((s) => s.theme)
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') delete root.dataset.theme
    else root.dataset.theme = theme
    const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1a0d10' : '#fbf0f0')
  }, [theme])
}

export default function App() {
  useTheme()
  const profile = useStore((s) => s.profile)
  const [tab, setTab] = useState<Tab>('today')
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  return (
    <ToastHost>
      <main className="app">{!profile ? <Welcome /> : <Screen tab={tab} />}</main>
      {profile && (
        <div className="tabs">
          <nav aria-label="Main">
            {TABS.map(([id, label, ic]) => (
              <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
                {ic}
                {label}
              </button>
            ))}
          </nav>
        </div>
      )}
    </ToastHost>
  )
}

function Screen({ tab }: { tab: Tab }) {
  switch (tab) {
    case 'today': return <Today />
    case 'progress': return <Progress />
    case 'plan': return <Plan />
    case 'fast': return <FastScreen />
    case 'me': return <Me />
  }
}

function Welcome() {
  const setProfile = useStore((s) => s.setProfile)
  const setWeight = useStore((s) => s.setWeight)
  const [sync, setSync] = useState(false)
  return (
    <div className="stack" style={{ paddingTop: 12 }}>
      <div>
        <div style={{ fontSize: 40 }} aria-hidden>🌱</div>
        <h1 style={{ fontSize: 36, lineHeight: 1.1 }}>Welcome to Bloom</h1>
        <p className="mut" style={{ margin: '8px 0 0' }}>A few details and we'll work out your daily calories and macros. You can change any of this later.</p>
      </div>
      <button className="btn ghost block" onClick={() => setSync(true)}>
        {Icon.sync} Use sync from another phone
      </button>
      <SyncSheet open={sync} onClose={() => setSync(false)} />
      <ProfileForm
        initial={DEFAULT_PROFILE}
        saveLabel="Start tracking"
        onSave={(p, kg) => {
          setWeight(todayKey(), kg)
          setProfile({ ...p, startWeightKg: kg })
        }}
      />
    </div>
  )
}
