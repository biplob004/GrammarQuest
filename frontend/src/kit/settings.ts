/** Player settings, persisted per browser. */
import { useSyncExternalStore } from 'react'

export type Settings = { sfx: boolean; voice: boolean; autoVoice: boolean; subtitles: boolean }
const DEFAULTS: Settings = { sfx: true, voice: true, autoVoice: true, subtitles: false }
const KEY = 'game-settings'

function load(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return DEFAULTS }
}

let settings = load()
const listeners = new Set<() => void>()

export const getSettings = () => settings

export function setSetting<K extends keyof Settings>(k: K, v: Settings[K]) {
  settings = { ...settings, [k]: v }
  try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* storage blocked */ }
  listeners.forEach(l => l())
}

export function subscribeSettings(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export const useSettings = () => useSyncExternalStore(subscribeSettings, getSettings)
