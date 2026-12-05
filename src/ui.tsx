import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/* ---------- icons (simple strokes, 24px grid) ---------- */
const P = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
)
export const Icon = {
  today: P('M4 7h16M4 12h16M4 17h10'),
  progress: P('M3 17l5-5 4 4 8-9M15 7h5v5'),
  plan: P('M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z'),
  fast: P('M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z'),
  me: P('M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5'),
  plus: P('M12 5v14M5 12h14'),
  minus: P('M5 12h14'),
  left: P('M15 5l-7 7 7 7'),
  right: P('M9 5l7 7-7 7'),
  close: P('M6 6l12 12M18 6L6 18'),
  search: P('M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4'),
  scan: P('M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M7 9v6M10 9v6M13 9v6M16 9v6'),
  bolt: P('M13 3L5 14h6l-1 7 8-11h-6l1-7z'),
  copy: P('M9 9h10v10H9zM5 15V5h10'),
  trash: P('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'),
  check: P('M5 12l5 5L20 7'),
  flame: P('M12 3c1 3 5 5 5 10a5 5 0 01-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z'),
  drop: P('M12 3c3 4 6 7.5 6 11a6 6 0 01-12 0c0-3.5 3-7 6-11z'),
  run: P('M13 4a1.5 1.5 0 100 3 1.5 1.5 0 000-3zM7 21l3-6 3 2v5M9 11l3-3 3 3 3 1M10 15l-2-3'),
  bookmark: P('M6 3h12v18l-6-4-6 4z'),
  cart: P('M3 4h2l2.5 11h11L21 7H7M9 20a1 1 0 100-2 1 1 0 000 2zM18 20a1 1 0 100-2 1 1 0 000 2z'),
  bell: P('M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0'),
  edit: P('M4 20h4L19 9l-4-4L4 16v4z'),
  sync: P('M20 11a8 8 0 00-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0014.3 4.9L20 16M20 20v-4h-4'),
}

/* ---------- bottom sheet with enter/exit transitions ---------- */
export function Sheet({
  open,
  onClose,
  title,
  children,
  full,
  action,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  full?: boolean
  action?: ReactNode
}) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (open) {
      setMounted(true)
      // Two frames so the start position is painted before transitioning in.
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
      return () => cancelAnimationFrame(id)
    }
    setShown(false)
    const t = setTimeout(() => setMounted(false), 330)
    return () => clearTimeout(t)
  }, [open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  const drag = useDragToClose(onClose)
  if (!mounted) return null
  return createPortal(
    <div className={shown ? 'sheet-in' : ''}>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" data-full={full ? 'true' : 'false'} ref={drag.ref}>
        <div className="grab" {...drag.handle} />
        <header {...drag.handle}>
          <h2>{title}</h2>
          {action ?? (
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              {Icon.close}
            </button>
          )}
        </header>
        <div className="body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/** Drag the sheet header down to dismiss. Follows the finger 1:1, closes on distance or velocity. */
function useDragToClose(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const st = useRef<{ y: number; t: number; dy: number } | null>(null)
  const handle = {
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.target as HTMLElement).closest('button')) return
      st.current = { y: e.clientY, t: performance.now(), dy: 0 }
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      if (ref.current) ref.current.style.transition = 'none'
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!st.current || !ref.current) return
      const dy = Math.max(0, e.clientY - st.current.y)
      st.current.dy = dy
      ref.current.style.transform = `translateY(${dy}px)`
    },
    onPointerUp: () => {
      const s = st.current
      st.current = null
      const el = ref.current
      if (!s || !el) return
      el.style.transition = ''
      const v = s.dy / Math.max(1, performance.now() - s.t)
      if (s.dy > 120 || v > 0.5) onClose()
      el.style.transform = ''
    },
  }
  return { ref, handle: { ...handle, onPointerCancel: handle.onPointerUp, style: { touchAction: 'none' as const } } }
}

/* ---------- toast ---------- */
interface ToastMsg { text: string; undo?: () => void; id: number }
const ToastCtx = createContext<(text: string, undo?: () => void) => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastHost({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null)
  const [show, setShow] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const push = useCallback((text: string, undo?: () => void) => {
    clearTimeout(timer.current)
    setMsg({ text, undo, id: Date.now() })
    setShow(true)
    timer.current = setTimeout(() => setShow(false), undo ? 4000 : 2200)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast" data-show={show} role="status" aria-live="polite">
        <span>{msg?.text}</span>
        {msg?.undo && (
          <button
            onClick={() => {
              msg.undo?.()
              setShow(false)
            }}
          >
            Undo
          </button>
        )}
      </div>
    </ToastCtx.Provider>
  )
}

/* ---------- progress ring ---------- */
export function Ring({ value, max, color, size = 168, stroke = 14, children }: { value: number; max: number; color: string; size?: number; stroke?: number; children?: ReactNode }) {
  const rad = (size - stroke) / 2
  const len = 2 * Math.PI * rad
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={rad} fill="none" stroke="var(--card2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={rad}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={len * (1 - pct)}
        />
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  )
}

export function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min(1, value / max) : 0
  return (
    <div className="bar" style={{ color }}>
      <i style={{ transform: `scaleX(${pct})` }} />
    </div>
  )
}

export function Check({ on }: { on: boolean }) {
  return (
    <span className="check" data-on={on}>
      {Icon.check}
    </span>
  )
}

/** Number input that keeps a text buffer so people can clear and retype on phones. */
export function NumInput({
  value,
  onChange,
  step = 'any',
  placeholder,
  ...rest
}: { value: number | ''; onChange: (n: number | '') => void; step?: string; placeholder?: string } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange'
>) {
  const [buf, setBuf] = useState(value === '' ? '' : String(value))
  useEffect(() => {
    if (buf === '' && value === '') return
    if (Number(buf) !== value) setBuf(value === '' ? '' : String(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <input
      className="input num"
      inputMode="decimal"
      type="text"
      step={step}
      placeholder={placeholder}
      value={buf}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.')
        if (!/^\d*\.?\d*$/.test(t)) return
        setBuf(t)
        onChange(t === '' || t === '.' ? '' : Number(t))
      }}
      {...rest}
    />
  )
}
