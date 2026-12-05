import { useEffect, useState } from 'react'
import { connect, disconnect, fromCode, syncNow, toCode, useSync } from '../lib/sync'
import { Icon, Sheet, useToast } from '../ui'

function ago(t?: number) {
  if (!t) return 'never'
  const s = Math.round((Date.now() - t) / 1000)
  if (s < 45) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return new Date(t).toLocaleDateString()
}

export function SyncCard() {
  const { cfg, status, error, lastSync } = useSync()
  const [open, setOpen] = useState(false)
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])
  return (
    <>
      <button className="card item" style={{ padding: 16 }} onClick={() => setOpen(true)}>
        <span style={{ width: 24, color: status === 'error' ? 'var(--c)' : 'var(--acc)' }}>{Icon.sync}</span>
        <div className="grow">
          <div className="t">{cfg ? 'Sync is on' : 'Sync across devices'}</div>
          <div className="s" style={{ whiteSpace: 'normal' }}>
            {!cfg
              ? 'Back up to a private GitHub repo and use Bloom on more than one device'
              : status === 'syncing'
                ? 'Syncing…'
                : status === 'error'
                  ? error
                  : `${cfg.owner}/${cfg.repo} · synced ${ago(lastSync)}`}
          </div>
        </div>
        <span style={{ width: 20 }} className="mut">{Icon.right}</span>
      </button>
      <SyncSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function SyncSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { cfg, status } = useSync()
  const toast = useToast()
  const [repo, setRepo] = useState('LazyThomas/jaime-fitness-data')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [showCode, setShowCode] = useState(false)

  const submit = async () => {
    setErr('')
    const fromC = fromCode(token)
    const [owner, name] = repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '').split('/')
    const c = fromC ?? (owner && name ? { owner, repo: name, token: token.trim() } : null)
    if (!c || !c.token) return setErr('Enter the repo as owner/name and paste the token or setup code.')
    setBusy(true)
    try {
      await connect(c)
      toast('Sync is on')
      setToken('')
      onClose()
    } catch (e) {
      setErr((e as Error).message || 'Couldn’t connect.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Sync across devices" full>
      {cfg ? (
        <div className="stack">
          <div className="card small">
            Bloom saves to <b>{cfg.owner}/{cfg.repo}</b> on GitHub a few seconds after each change, and pulls in changes from other devices when it opens.
          </div>
          <button className="btn block" disabled={status === 'syncing'} onClick={() => void syncNow().then(() => toast(useSync.getState().status === 'error' ? 'Sync failed' : 'Synced'))}>
            {Icon.sync} {status === 'syncing' ? 'Syncing…' : 'Sync now'}
          </button>
          <div className="card stack small">
            <b>Add another phone</b>
            <span className="mut">Copy this setup code, open Bloom on the other phone, tap “Use sync from another phone”, and paste it. Treat it like a password.</span>
            {showCode ? (
              <>
                <textarea className="input" readOnly value={toCode(cfg)} rows={3} style={{ padding: 12, fontFamily: 'monospace', fontSize: 13 }} onFocus={(e) => e.target.select()} />
                <button className="btn ghost" onClick={() => navigator.clipboard?.writeText(toCode(cfg)).then(() => toast('Setup code copied'), () => toast('Select the code and copy it'))}>
                  {Icon.copy} Copy code
                </button>
              </>
            ) : (
              <button className="btn ghost" onClick={() => setShowCode(true)}>Show setup code</button>
            )}
          </div>
          <button
            className="btn plain"
            onClick={() => {
              disconnect()
              toast('Sync turned off on this phone')
            }}
          >
            Turn off sync on this phone
          </button>
          <p className="small mut" style={{ margin: 0 }}>Turning it off keeps everything on this phone and in GitHub. Nothing is deleted.</p>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <div className="card small stack" style={{ gap: 8 }}>
            <b>Already set up on another phone?</b>
            <span className="mut">Paste the setup code from that phone (Me, then Sync) into the box below and tap Connect.</span>
          </div>
          <details className="card small">
            <summary style={{ fontWeight: 600, cursor: 'pointer', minHeight: 28 }}>First time: set up GitHub (about 3 minutes)</summary>
            <ol className="mut" style={{ paddingLeft: 20, margin: '8px 0 0', display: 'grid', gap: 8 }}>
              <li>
                <a href="https://github.com/new?name=jaime-fitness-data&visibility=private&description=Bloom%20app%20data" target="_blank" rel="noreferrer">Create a <b>private</b> repo</a> named jaime-fitness-data.
              </li>
              <li>
                <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Create a fine-grained token</a>. Name it “Bloom”, set expiration to a year (or no expiration), under Repository access pick <b>Only select repositories</b> and choose jaime-fitness-data, then under Permissions set <b>Contents</b> to <b>Read and write</b>.
              </li>
              <li>Tap Generate, copy the token, and paste it below.</li>
            </ol>
          </details>
          <label className="field">
            <span>Private repo (owner/name)</span>
            <input className="input" value={repo} onChange={(e) => setRepo(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          </label>
          <label className="field">
            <span>Token or setup code</span>
            <input className="input" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_… or bloom:…" autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="off" type="password" />
          </label>
          {err && <p className="small" style={{ color: 'var(--acc)', margin: 0 }}>{err}</p>}
          <button className="btn block" disabled={busy || !token.trim()}>{busy ? 'Connecting…' : 'Connect'}</button>
          <p className="small mut" style={{ margin: 0 }}>The token stays on this phone and only works on that one repo. If both phones change the same thing, the newest change wins.</p>
        </form>
      )}
    </Sheet>
  )
}
