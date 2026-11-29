/** Short game sound effects (pre-rendered files in /sfx). Narration lives in voice.ts. */
import { getSettings } from './settings'

export type Sfx = 'click' | 'pop' | 'correct' | 'wrong' | 'combo' | 'star' | 'unlock' | 'levelup' | 'win' | 'lose' | 'step' | 'tick' | 'drop'

const pool = new Map<Sfx, HTMLAudioElement>()

export function sfx(name: Sfx, volume = 0.6) {
  if (!getSettings().sfx) return
  try {
    let a = pool.get(name)
    if (!a) { a = new Audio(`/sfx/${name}.mp3`); pool.set(name, a) }
    const n = a.cloneNode() as HTMLAudioElement
    n.volume = volume
    void n.play().catch(() => {})
  } catch { /* no audio */ }
}
