import { useEffect } from 'react'
import { getUI } from './data'
import { useVoice } from './voice'

/** Plays guide.<step> the first time the learner opens that kind of step (respects auto-play). */
export function useGuide(step: string | null) {
  const voice = useVoice()
  useEffect(() => {
    if (!step) return
    const key = `gq-guide-${step}`
    try { if (localStorage.getItem(key)) return } catch { return }
    const heard = () => { try { localStorage.setItem(key, '1') } catch { /* ignore */ } }
    return voice.later(() => getUI().then(u => u.guides[step]?.audio ?? null), 450, { auto: true, onStart: heard })
  }, [step, voice])
}

/** Auto-plays a clip once shortly after mount (if auto-play is on). */
export function useAutoPlay(src: string | null | undefined, onceKey?: string) {
  const voice = useVoice()
  useEffect(() => {
    if (!src) return
    if (onceKey) {
      try { if (localStorage.getItem(onceKey)) return } catch { return }
    }
    const heard = () => { if (onceKey) try { localStorage.setItem(onceKey, '1') } catch { /* ignore */ } }
    return voice.later(src, 400, { auto: true, onStart: heard })
  }, [src, onceKey, voice])
}

/** Spoken praise or encouragement for a finished round. */
export function celebrationClip(ratio: number) {
  return () => getUI().then(u => {
    const list = ratio === 1 ? [u.perfect] : ratio >= 0.7 ? u.praise : u.encourage
    return list[Math.floor(Math.random() * list.length)]?.audio ?? null
  })
}
