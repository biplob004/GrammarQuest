import { useEffect } from 'react'
import { api } from './api'

const BEAT = 15        // seconds per report
const IDLE = 60_000    // no input for a minute = not studying

let lastInput = Date.now()
for (const ev of ['pointerdown', 'keydown', 'scroll', 'wheel', 'touchstart'] as const)
  window.addEventListener(ev, () => { lastInput = Date.now() }, { passive: true })

/** Studying right now: this tab is in front, the window has focus, and there was input in the last minute. */
function active() {
  return document.visibilityState === 'visible' && document.hasFocus() && Date.now() - lastInput < IDLE
}

/**
 * Counts active study time on a unit. Background tabs, another app in front, or a minute with no
 * input don't count. Time is reported in small beats, and whatever is pending is sent as soon as
 * the tab goes to the background or the page closes.
 */
export function useTimeTracker(unit: string | null, kind: string | null) {
  useEffect(() => {
    if (!unit || !kind) return
    let acc = 0
    const flush = () => { if (acc > 0) { api.time(unit, kind, acc); acc = 0 } }
    const tick = setInterval(() => {
      if (active()) acc += 1
      if (acc >= BEAT) flush()
    }, 1000)
    const onHide = () => { if (document.visibilityState !== 'visible') flush() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('blur', flush)
    window.addEventListener('pagehide', flush)
    return () => {
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('blur', flush)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [unit, kind])
}

export function fmtTime(sec = 0) {
  if (sec < 60) return sec ? `${sec}s` : '–'
  const m = Math.round(sec / 60)
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}
