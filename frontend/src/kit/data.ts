import { useEffect, useState, useSyncExternalStore } from 'react'
import { api } from './api'
import type { Tag, Tags, UIStrings } from './types'

let tagCache: Record<string, Tag> | null = null

/** Every tag (parts of speech, helpers, sentence roles, verb forms and noun kinds) by its key. */
export function useTags(): Record<string, Tag> {
  const [t, setT] = useState(tagCache ?? {})
  useEffect(() => {
    if (tagCache) return
    api.tags().then((x: Tags) => { tagCache = { ...x.pos, ...x.helpers, ...x.roles, ...x.forms }; setT(tagCache) }).catch(() => {})
  }, [])
  return t
}

let uiCache: UIStrings | null = null
export function useUI() {
  const [u, setU] = useState(uiCache)
  useEffect(() => { if (!uiCache) api.ui().then(x => { uiCache = x; setU(x) }).catch(() => {}) }, [])
  return u
}
export const getUI = () => (uiCache ? Promise.resolve(uiCache) : api.ui().then(x => (uiCache = x)))

// ---- review-due count for the HUD badge (updated whenever course data is fetched) ----
let reviewDue = 0
const dueListeners = new Set<() => void>()
export function noteReviewDue(n: number) { if (n !== reviewDue) { reviewDue = n; dueListeners.forEach(l => l()) } }
export const useReviewDue = () => useSyncExternalStore(l => { dueListeners.add(l); return () => { dueListeners.delete(l) } }, () => reviewDue)
