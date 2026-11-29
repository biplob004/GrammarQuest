/** Today's AI limits (whole app). The server is the judge; this only remembers what it said last. */
import { useSyncExternalStore } from 'react'

export type LimitGroup = 'tts' | 'llm'
type State = Record<LimitGroup, { reached: boolean; message: string }>

let state: State = { tts: { reached: false, message: '' }, llm: { reached: false, message: '' } }
const listeners = new Set<() => void>()

function set(next: State) { state = next; listeners.forEach(l => l()) }

/** The server refused a call because the day's limit is used up. */
export function markLimit(g: LimitGroup, message: string) {
  if (!state[g].reached || (message && message !== state[g].message))
    set({ ...state, [g]: { reached: true, message: message || state[g].message } })
}

/** Ask the server again (a new day resets the limits). Keeps the old state if the request fails. */
export async function refreshLimits(): Promise<State> {
  try {
    const { api } = await import('./api')
    const r = await api.limits()
    set({ tts: { reached: r.tts.reached, message: r.tts.message }, llm: { reached: r.llm.reached, message: r.llm.message } })
  } catch { /* offline: keep what we know */ }
  return state
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useLimits = () => useSyncExternalStore(subscribe, () => state)
