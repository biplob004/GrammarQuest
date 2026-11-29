/** The current player (simple username login, remembered in this browser). */
import { useSyncExternalStore } from 'react'

const KEY = 'gq-player'
let current: string | null = (() => { try { return localStorage.getItem(KEY) } catch { return null } })()
const listeners = new Set<() => void>()

export const getUser = () => current

export function setUser(name: string | null) {
  if (name === current) return
  current = name
  try { if (name) localStorage.setItem(KEY, name); else localStorage.removeItem(KEY) } catch { /* storage blocked */ }
  listeners.forEach(l => l())
}

export function subscribeUser(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export const useUser = () => useSyncExternalStore(subscribeUser, getUser)

/** fetch() that says who is playing. A 401 means the login is gone, so return to the start screen. */
export async function authFetch(url: string, init: RequestInit = {}) {
  const name = current
  const headers = new Headers(init.headers)
  if (name) headers.set('X-User', encodeURIComponent(name))
  const r = await fetch(url, { ...init, headers })
  if (r.status === 401 && name) setUser(null)
  return r
}
