/*
 * Sync through a private GitHub repo.
 *
 * The app's data is saved as one JSON file (bloom-data.json) in a private repo,
 * using a fine-grained token that can only read and write that one repo.
 * Every piece of data carries a "last changed" time stamp, so when two phones
 * both changed things, each piece keeps whichever change is newest.
 */
import { create } from 'zustand'
import { useStore } from './store'

type S = ReturnType<typeof useStore.getState>

/** Whole-value keys and keyed maps (synced per day / per entry). */
const WHOLE = ['profile', 'customFoods', 'meals', 'grocery', 'fast', 'fasts', 'fastTargetH', 'usdaKey'] as const
const MAPS = ['days', 'weights', 'plan'] as const
type Data = Record<string, unknown>
type Stamps = Record<string, number>

const FILE = 'bloom-data.json'
const CFG_KEY = 'bloom-sync'
const STAMP_KEY = 'bloom-stamps'

export interface SyncConfig { owner: string; repo: string; token: string }

interface SyncState {
  cfg: SyncConfig | null
  status: 'off' | 'idle' | 'syncing' | 'error'
  error?: string
  lastSync?: number
}

function load<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(k)
    return v ? (JSON.parse(v) as T) : d
  } catch {
    return d
  }
}

export const useSync = create<SyncState>(() => {
  const cfg = load<SyncConfig | null>(CFG_KEY, null)
  return { cfg, status: cfg ? 'idle' : 'off', lastSync: load<number | undefined>('bloom-last-sync', undefined) }
})

/* ---------- time stamps for local changes ---------- */

let stamps: Stamps = load<Stamps>(STAMP_KEY, {})
let applying = false
const saveStamps = () => localStorage.setItem(STAMP_KEY, JSON.stringify(stamps))

function units(s: Partial<S>): Map<string, unknown> {
  const m = new Map<string, unknown>()
  for (const k of WHOLE) m.set(k, s[k])
  for (const k of MAPS) for (const [sub, v] of Object.entries((s[k] as Record<string, unknown>) ?? {})) m.set(`${k}/${sub}`, v)
  return m
}

/** Stamp everything that exists but has never been stamped (first run, or data from before sync). */
function stampMissing(s: S) {
  let changed = false
  for (const [k] of units(s)) if (!(k in stamps)) ((stamps[k] = 1), (changed = true))
  if (changed) saveStamps()
}

useStore.subscribe((next, prev) => {
  if (applying) return
  const a = units(prev), b = units(next)
  const now = Date.now()
  let changed = false
  for (const [k, v] of b) if (a.get(k) !== v) ((stamps[k] = now), (changed = true))
  for (const k of a.keys()) if (!b.has(k)) ((stamps[k] = now), (changed = true)) // deletion
  if (changed) {
    saveStamps()
    schedule()
  }
})

/* ---------- merge ---------- */

function snapshot(): { data: Data; stamps: Stamps } {
  const s = useStore.getState()
  stampMissing(s)
  const data: Data = {}
  for (const k of WHOLE) data[k] = s[k]
  for (const k of MAPS) data[k] = s[k]
  return { data, stamps: { ...stamps } }
}

function getUnit(d: Data, key: string) {
  const [k, sub] = key.split('/')
  if (sub === undefined) return d[k]
  return (d[k] as Record<string, unknown> | undefined)?.[sub]
}

function merge(local: { data: Data; stamps: Stamps }, remote: { data: Data; stamps: Stamps }) {
  const out: Data = {}
  const st: Stamps = {}
  for (const k of MAPS) out[k] = {}
  const keys = new Set([...Object.keys(local.stamps), ...Object.keys(remote.stamps)])
  for (const key of keys) {
    const l = local.stamps[key] ?? 0, r = remote.stamps[key] ?? 0
    const src = r > l ? remote : local
    st[key] = Math.max(l, r)
    const v = getUnit(src.data, key)
    const [k, sub] = key.split('/')
    if (sub === undefined) out[k] = v
    else if (v !== undefined) (out[k] as Record<string, unknown>)[sub] = v
  }
  for (const k of WHOLE) if (!(k in out)) out[k] = local.data[k]
  return { data: out, stamps: st }
}

/* ---------- GitHub contents API ---------- */

const enc = (s: string) => {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
const dec = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)))

async function gh(cfg: SyncConfig, path: string, init?: RequestInit) {
  return fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
    cache: 'no-store',
  })
}

class SyncError extends Error {}

async function readRemote(cfg: SyncConfig): Promise<{ sha?: string; body?: { data: Data; stamps: Stamps } }> {
  const r = await gh(cfg, `/contents/${FILE}`)
  if (r.status === 404) return {}
  if (r.status === 401) throw new SyncError('The GitHub token was rejected. It may have expired.')
  if (!r.ok) throw new SyncError(`GitHub said ${r.status}.`)
  const j = await r.json()
  let text: string
  if (j.content) text = dec(j.content)
  else {
    // Files over 1 MB come back without content; read the blob instead.
    const b = await gh(cfg, `/git/blobs/${j.sha}`)
    if (!b.ok) throw new SyncError(`GitHub said ${b.status}.`)
    text = dec((await b.json()).content)
  }
  return { sha: j.sha, body: JSON.parse(text) }
}

export async function checkRepo(cfg: SyncConfig) {
  const r = await gh(cfg, '')
  if (r.status === 401) throw new SyncError('GitHub rejected that token. Check that you copied all of it.')
  if (r.status === 404) throw new SyncError("Couldn't find that repo with this token. Check the repo name and that the token was given access to it.")
  if (!r.ok) throw new SyncError(`GitHub said ${r.status}.`)
  const j = await r.json()
  if (!j.private) throw new SyncError('That repo is public. Use a private repo so your data stays private.')
  if (j.permissions && !j.permissions.push) throw new SyncError('This token can read the repo but not save to it. Give it “Contents: Read and write”.')
}

/* ---------- sync loop ---------- */

let running: Promise<void> | null = null
let again = false
let timer: ReturnType<typeof setTimeout> | undefined

function schedule(ms = 2500) {
  if (!useSync.getState().cfg) return
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), ms)
}

export function syncNow(): Promise<void> {
  const cfg = useSync.getState().cfg
  if (!cfg) return Promise.resolve()
  if (!navigator.onLine) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    useSync.setState({ status: 'syncing', error: undefined })
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const remote = await readRemote(cfg)
        const local = snapshot()
        const merged = remote.body ? merge(local, remote.body) : local
        // Bring merged data into the app without re-stamping it as a local change.
        applying = true
        try {
          useStore.setState(merged.data as Partial<S>)
        } finally {
          applying = false
        }
        stamps = merged.stamps
        saveStamps()
        const text = JSON.stringify({ v: 1, ...merged })
        if (remote.body && text === JSON.stringify({ v: 1, ...remote.body })) break
        const put = await gh(cfg, `/contents/${FILE}`, {
          method: 'PUT',
          body: JSON.stringify({ message: `Sync ${new Date().toISOString()}`, content: enc(text), ...(remote.sha ? { sha: remote.sha } : {}) }),
        })
        if (put.ok) break
        if (put.status === 409 || put.status === 422) continue // another phone saved first; merge again
        if (put.status === 403 || put.status === 404) throw new SyncError('This token can’t save to the repo. Give it “Contents: Read and write”.')
        throw new SyncError(`GitHub said ${put.status}.`)
      }
      const t = Date.now()
      localStorage.setItem('bloom-last-sync', String(t))
      useSync.setState({ status: 'idle', lastSync: t })
    } catch (e) {
      useSync.setState({ status: 'error', error: e instanceof SyncError ? e.message : 'Couldn’t reach GitHub. It will retry when you’re back online.' })
    } finally {
      running = null
      if (again) {
        again = false
        schedule(500)
      }
    }
  })()
  return running
}

export async function connect(cfg: SyncConfig) {
  await checkRepo(cfg)
  localStorage.setItem(CFG_KEY, JSON.stringify(cfg))
  useSync.setState({ cfg, status: 'idle', error: undefined })
  await syncNow()
  const s = useSync.getState()
  if (s.status === 'error') throw new SyncError(s.error)
}

export function disconnect() {
  localStorage.removeItem(CFG_KEY)
  localStorage.removeItem('bloom-last-sync')
  useSync.setState({ cfg: null, status: 'off', error: undefined, lastSync: undefined })
}

/** A setup code bundles repo + token so a second phone can connect by pasting one line. */
export const toCode = (c: SyncConfig) => `bloom:${btoa(`${c.owner}/${c.repo}:${c.token}`)}`
export function fromCode(code: string): SyncConfig | null {
  const m = code.trim().match(/^bloom:([A-Za-z0-9+/=]+)$/)
  if (!m) return null
  try {
    const [repoPart, token] = atob(m[1]).split(/:(.*)/s)
    const [owner, repo] = repoPart.split('/')
    return owner && repo && token ? { owner, repo, token } : null
  } catch {
    return null
  }
}

export function startSync() {
  if (useSync.getState().cfg) void syncNow()
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && schedule(200))
  window.addEventListener('online', () => schedule(200))
  // Save quickly when the app is being put away.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && timer) {
      clearTimeout(timer)
      void syncNow()
    }
  })
}
