// Service worker registration and self-updating.
// The new worker takes over by itself (skipWaiting + clientsClaim), but the page on screen keeps running
// the old code until it reloads. Home screen apps on iPhone are resumed rather than reloaded, so without
// this an update could stay hidden for days.

const CHECK_EVERY = 60_000

/** Never reload over something she is typing or an open sheet. */
const busy = () => !!document.querySelector('[role="dialog"], form') || !!document.activeElement?.matches('input, textarea, select')

export function startUpdates() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const sw = navigator.serviceWorker
  let hadWorker = !!sw.controller // false on the very first visit, when there is nothing to update from
  let ready = false
  let touched = false // since the app last came to the front
  let lastCheck = Date.now()
  let reg: ServiceWorkerRegistration | undefined

  const apply = () => {
    if (!ready || touched || busy()) return
    ready = false
    location.reload()
  }

  document.addEventListener('pointerdown', () => { touched = true }, { passive: true })
  sw.addEventListener('controllerchange', () => {
    if (hadWorker) ready = true
    hadWorker = true
    apply()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    touched = false
    apply()
    if (reg && Date.now() - lastCheck > CHECK_EVERY) {
      lastCheck = Date.now()
      reg.update().catch(() => {}) // offline: try again next time
    }
  })
  sw.register('./sw.js', { scope: './', updateViaCache: 'none' }).then((r) => { reg = r }, () => {})
}
