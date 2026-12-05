import { useEffect, useRef, useState } from 'react'

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']

async function makeDetector(): Promise<Detector> {
  const Native = (globalThis as unknown as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector
  if (Native) {
    try {
      const sup = await Native.getSupportedFormats()
      if (FORMATS.some((f) => sup.includes(f))) return new Native({ formats: FORMATS.filter((f) => sup.includes(f)) })
    } catch {
      /* fall through to the WebAssembly reader */
    }
  }
  // iPhone Safari has no BarcodeDetector, so load the bundled WebAssembly reader.
  const [{ BarcodeDetector, prepareZXingModule }, wasm] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm.default : prefix + path) } })
  return new BarcodeDetector({ formats: FORMATS as never }) as unknown as Detector
}

export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState('')
  const [manual, setManual] = useState('')
  const done = useRef(false)

  useEffect(() => {
    let stream: MediaStream | null = null
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false })
        if (stop) return stream.getTracks().forEach((t) => t.stop())
        const v = video.current!
        v.srcObject = stream
        await v.play()
        const det = await makeDetector()
        const tick = async () => {
          if (stop || done.current) return
          try {
            if (v.readyState >= 2) {
              const r = await det.detect(v)
              const code = r[0]?.rawValue
              if (code && !done.current) {
                done.current = true
                navigator.vibrate?.(30)
                onCode(code)
                return
              }
            }
          } catch {
            /* keep scanning */
          }
          timer = setTimeout(tick, 180)
        }
        tick()
      } catch (e) {
        setErr((e as Error).name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser settings, or type the barcode below.' : "Couldn't start the camera. You can type the barcode below.")
      }
    })()
    return () => {
      stop = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [onCode])

  return (
    <div className="stack">
      {!err ? (
        <div style={{ position: 'relative', borderRadius: 16, overflow: 'hidden' }}>
          <video ref={video} className="scan-video" playsInline muted />
          <div className="scan-frame" />
        </div>
      ) : (
        <div className="card mut">{err}</div>
      )}
      <p className="small mut center" style={{ margin: 0 }}>Point the camera at the barcode on the package.</p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (manual.trim().length >= 6) onCode(manual.trim())
        }}
      >
        <input className="input num" inputMode="numeric" placeholder="Or type the barcode number" value={manual} onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))} />
        <button className="btn" disabled={manual.length < 6}>Look up</button>
      </form>
    </div>
  )
}
