import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { useSettings } from './settings'
import { onVoiceStop, stopVoice, useVoice, useVoiceCurrent, useVoicePlaying } from './voice'

function SpeakerIcon({ px }: { px: number }) {
  return (
    <svg width={px} height={px} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 5 6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  )
}

function StopIcon({ px }: { px: number }) {
  return (
    <svg width={px} height={px} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="7" y="7" width="10" height="10" rx="2" />
    </svg>
  )
}

/** Small round speaker button for a pre-recorded clip (click again to stop), with an optional transcript. */
export function Speaker({ src, text, lang = 'hi', size = 'md', className = '' }: {
  src?: string | null; text?: string; lang?: 'hi' | 'en'; size?: 'sm' | 'md'; className?: string
}) {
  const voice = useVoice()
  const playing = useVoicePlaying(src)
  const s = useSettings()
  if (!src || !s.voice) return null
  const dim = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9'
  const px = size === 'sm' ? 16 : 18
  return (
    <span className={`inline-flex flex-col gap-1 ${className}`}>
      <button onClick={e => { e.stopPropagation(); voice.toggle(src) }}
        title={playing ? 'Stop' : lang === 'hi' ? 'Listen (Hindi)' : 'Listen'} aria-label={playing ? 'Stop' : 'Listen'}
        className={`inline-flex ${dim} items-center justify-center self-start rounded-full border transition ${playing
          ? 'border-blue bg-blue text-ground shadow-[0_0_0_6px_rgba(91,140,255,0.2)]'
          : 'border-line-2 bg-raised text-ink-2 hover:bg-[#252b58] hover:text-ink'}`}>
        {playing ? <StopIcon px={px - 2} /> : <SpeakerIcon px={px} />}
      </button>
      {text && s.subtitles && <span lang={lang} className="max-w-prose font-hindi text-sm leading-relaxed text-muted">{text}</span>}
    </span>
  )
}

/**
 * Speaker for text with no pre-recorded clip (chat replies). The voice is made on demand, part by
 * part: the first sentence plays as soon as it is ready while the next ones are made. Any stop
 * cancels the parts not made yet. Clips live only in this component's memory (blob URLs).
 */
export function LiveSpeaker({ text, autoKey = 0 }: { text: string; /** change to a new non-zero value to start speaking */ autoKey?: number }) {
  const voice = useVoice()
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle')
  const [cur, setCur] = useState<string | null>(null)
  const job = useRef<{ stopped: boolean; clips: Promise<string>[] } | null>(null)
  const now = useVoiceCurrent()
  const s = useSettings()
  const stateRef = useRef(state)
  stateRef.current = state

  const drop = () => {                  // cancel parts not made yet and free the ones in memory
    const j = job.current
    if (!j) return
    j.stopped = true
    j.clips.forEach(p => p.then(u => URL.revokeObjectURL(u), () => {}))
    job.current = null
  }
  const cancel = () => { drop(); setState(st => (st === 'error' ? st : 'idle')) }

  useEffect(() => () => drop(), [])
  useEffect(() => onVoiceStop(() => { if (stateRef.current === 'loading' || stateRef.current === 'playing') cancel() }), [])
  // another clip took over. Silence between two of our parts (the next one still being made) is not that.
  useEffect(() => {
    if ((state === 'playing' || state === 'loading') && cur && now && now !== cur) cancel()
  }, [now, state, cur])

  const playFrom = (j: NonNullable<typeof job.current>, i: number) => {
    if (j.stopped) return
    if (i >= j.clips.length) { drop(); setState('idle'); return }
    voice.play(async () => {
      try {
        const url = await j.clips[i]
        if (j.stopped) return null
        setCur(url); setState('playing')
        return url
      } catch { if (!j.stopped) { drop(); setState('error') } return null }
    }, { onEnd: () => { if (!j.stopped && i + 1 < j.clips.length) setState('loading'); playFrom(j, i + 1) } })
  }

  const start = async () => {
    drop()
    setCur(null)
    setState('loading')
    const j = { stopped: false, clips: [] as Promise<string>[] }
    job.current = j
    try {
      const { parts } = await api.speakParts(text)
      if (j.stopped) return
      let chain: Promise<unknown> = Promise.resolve()
      j.clips = parts.map(p => {
        const c = chain.then(() => { if (j.stopped) throw new Error('stopped'); return api.speakPart(p.text, p.lang) })
        chain = c.catch(() => {})
        return c
      })
    } catch { if (!j.stopped) { job.current = null; setState('error') } return }
    playFrom(j, 0)
  }
  const click = () => {
    if (state === 'playing' || state === 'loading') { stopVoice(); cancel(); return }
    void start()
  }

  const startRef = useRef(start)
  startRef.current = start
  useEffect(() => {                     // voice mode: speak this reply without a tap
    if (autoKey && s.voice && stateRef.current !== 'playing' && stateRef.current !== 'loading') void startRef.current()
  }, [autoKey]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!s.voice) return null
  const label = state === 'loading' ? 'Making the voice… (tap to stop)' : state === 'playing' ? 'Stop' : state === 'error' ? 'Voice failed, try again' : 'Listen'
  return (
    <button onClick={click} title={label} aria-label={label} aria-busy={state === 'loading'}
      data-active={state === 'loading' || state === 'playing' || undefined}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition ${state === 'playing'
        ? 'border-blue bg-blue text-ground' : state === 'error' ? 'border-bad text-bad' : 'border-line-2 bg-panel text-ink-2 hover:text-ink'}`}>
      {state === 'loading' ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        : state === 'playing' ? <StopIcon px={14} /> : <SpeakerIcon px={16} />}
    </button>
  )
}
