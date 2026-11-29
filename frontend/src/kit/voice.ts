/**
 * The narration channel: one clip at a time.
 *
 * A clip belongs to the component that started it. It stops when another clip starts, when
 * stopVoice() runs (page or tab change, screen transitions) or when its component unmounts.
 * Starts that are still pending (delayed with `later`, or waiting for a clip list to load) are
 * dropped by the same events, so nothing starts talking on a screen the learner has left.
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { getSettings, subscribeSettings } from './settings'

type Owner = { alive: boolean }
export type VoiceOpts = { auto?: boolean; onStart?: () => void; /** played to the end (not stopped) */ onEnd?: () => void }
/** A clip URL, or a function that finds it (may be async); resolved when it is time to play. */
export type VoiceSource = string | null | (() => string | null | Promise<string | null>)

let current: { audio: HTMLAudioElement; src: string; owner: Owner } | null = null
let generation = 0 // bumped by every stop: pending starts scheduled before it are dropped
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

function halt() {
  generation++
  if (current) {
    current.audio.pause()
    current = null
    emit()
  }
}

const stopListeners = new Set<() => void>()
/** Called on every explicit stop (stop button, page change, voice turned off), not when another clip starts. */
export function onVoiceStop(fn: () => void) { stopListeners.add(fn); return () => { stopListeners.delete(fn) } }

export function stopVoice() {
  halt()
  stopListeners.forEach(l => l())
}

subscribeSettings(() => { if (!getSettings().voice) stopVoice() })

function start(src: string, owner: Owner, opts: VoiceOpts) {
  const s = getSettings()
  if (!owner.alive || !s.voice || (opts.auto && !s.autoVoice)) return
  halt()
  const audio = new Audio(src)
  const entry = { audio, src, owner }
  current = entry
  const end = () => { if (current === entry) { current = null; emit() } }
  audio.addEventListener('ended', () => { const mine = current === entry; end(); if (mine) opts.onEnd?.() })
  audio.addEventListener('error', end)
  opts.onStart?.()
  emit()
  audio.play().catch(end)
}

function schedule(owner: Owner, source: VoiceSource, ms: number, opts: VoiceOpts) {
  const gen = generation
  let cancelled = false
  const run = async () => {
    const src = typeof source === 'function' ? await source() : source
    if (!cancelled && src && gen === generation && owner.alive) start(src, owner, opts)
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  if (ms > 0) timer = setTimeout(run, ms)
  else void run()
  return () => { cancelled = true; clearTimeout(timer) }
}

/** Voice owned by the calling component. `play`/`later` return a cancel function. */
export function useVoice() {
  const owner = useRef<Owner>({ alive: true })
  useEffect(() => {
    const o = owner.current
    o.alive = true
    return () => {
      o.alive = false
      if (current?.owner === o) stopVoice()
    }
  }, [])
  return useMemo(() => ({
    play: (source: VoiceSource, opts: VoiceOpts = {}) => schedule(owner.current, source, 0, opts),
    later: (source: VoiceSource, ms: number, opts: VoiceOpts = {}) => schedule(owner.current, source, ms, opts),
    toggle: (src: string) => { if (current?.src === src) stopVoice(); else schedule(owner.current, src, 0, {}) },
  }), [])
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const playingSrc = () => current?.src ?? null

/** The clip playing right now, if any. */
export function useVoiceCurrent() {
  return useSyncExternalStore(subscribe, playingSrc)
}

/** True while `src` is the clip being played. */
export function useVoicePlaying(src: string | null | undefined) {
  const playing = useSyncExternalStore(subscribe, playingSrc)
  return !!src && playing === src
}
