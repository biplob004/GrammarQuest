/** The player's XP / level / streak, kept in one small store. */
import { useEffect, useSyncExternalStore } from 'react'
import { api } from './api'
import { subscribeUser } from './session'
import type { Profile } from './types'

let profile: Profile | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

export function setProfile(p: Profile) {
  profile = p
  emit()
}

export function loadProfile() {
  api.profile().then(p => setProfile(p)).catch(() => {})
}

subscribeUser(() => { profile = null; emit() })

export function useProfile() {
  const p = useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => profile)
  useEffect(() => { if (!profile) loadProfile() }, [])
  return p
}
