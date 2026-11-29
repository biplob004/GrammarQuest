import { useEffect, useState } from 'react'
import { api } from './api'

/** Run an async loader when deps change; `reload()` runs it again. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; n: number }>({ data: null, error: null, n: 0 })
  useEffect(() => {
    let live = true
    fn().then(d => { if (live) setState(s => ({ ...s, data: d, error: null })) })
      .catch(e => { if (live) setState(s => ({ ...s, error: String(e.message ?? e) })) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, state.n])
  return { data: state.data, error: state.error, reload: () => setState(s => ({ ...s, n: s.n + 1 })) }
}

export function useLlm() {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => { api.status().then(s => setOk(s.llm)).catch(() => setOk(false)) }, [])
  return ok
}

/** Normalise a typed sentence for comparing with accepted answers. */
export function norm(s: string) {
  return s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^\w\s']/g, ' ').replace(/\s+/g, ' ').trim()
}

export function shuffle<T>(a: T[]): T[] {
  const arr = [...a]
  for (let i = arr.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[k]] = [arr[k], arr[i]]
  }
  return arr
}
