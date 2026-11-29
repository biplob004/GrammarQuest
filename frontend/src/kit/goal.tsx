/**
 * Today's goal: active minutes in each part (Learn, Examples, Practise), and what was
 * learnt today. One small store, refreshed while the app is open; when the goal is first met on a
 * day, a message says what the learner did today.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { api } from './api'
import { useUI } from './data'
import { confetti } from './fx'
import { sfx } from './sound'
import { Button, Say } from './ui'
import { useVoice } from './voice'
import type { Today } from './types'

let today: Today | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

export function refreshToday() {
  api.today().then(t => { today = t; emit() }).catch(() => {})
}

export function useToday() {
  const t = useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => today)
  useEffect(() => { if (!today) refreshToday() }, [])
  return t
}

export const fmtMin = (sec: number) => `${Math.floor(sec / 60)}`

/** "Today you worked on …": one plain paragraph built from today's numbers. */
export function learntText(t: Today): string {
  const l = t.learnt
  const out: string[] = []
  const titles = l.units.map(u => u.title)
  out.push(`You spent ${l.minutes} minutes learning today${titles.length ? `, on ${titles.join(' and ')}` : ''}.`)
  if (l.answers) {
    const fresh = l.units.reduce((n, u) => n + u.new, 0)
    out.push(`You answered ${l.answers} question${l.answers > 1 ? 's' : ''} and got ${l.right} right${fresh ? `, ${fresh} of them new to you` : ''}.`)
  }
  if (l.gems.length) out.push(`You found ${l.gems.length === 1 ? 'a gem' : `${l.gems.length} gems`}.`)
  return out.join(' ')
}

const dayKey = () => `gq-goal-done-${new Date().toDateString()}`

/** Mounted once in the layout: keeps today's goal fresh and celebrates it once per day. */
export function GoalWatcher() {
  const t = useToday()
  const ui = useUI()
  const voice = useVoice()
  const [show, setShow] = useState(false)
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') refreshToday() }
    const id = setInterval(tick, 20_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [])
  useEffect(() => {
    if (!t?.goal.done) return
    try { if (localStorage.getItem(dayKey())) return; localStorage.setItem(dayKey(), '1') } catch { return }
    setShow(true)
    sfx('win', 0.6)
    confetti()
    if (ui?.goal_done?.audio) voice.later(ui.goal_done.audio, 900, { auto: true })
  }, [t?.goal.done, ui, voice])

  return (
    <AnimatePresence>
      {show && t && (
        <motion.div className="fixed inset-0 z-[58] grid place-items-center bg-ground/85 p-5 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true" aria-label="Daily goal complete">
          <motion.div initial={{ scale: 0.8, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', bounce: 0.4 }}
            className="flex w-full max-w-lg flex-col items-center gap-4 rounded-[2rem] border border-line bg-panel p-8 text-center shadow-2xl">
            <motion.div aria-hidden="true" className="text-[112px] leading-none" initial={{ rotate: -15, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }}
              transition={{ type: 'spring', bounce: 0.6, delay: 0.15 }}>🎉</motion.div>
            <h2 className="m-0 font-display text-3xl font-extrabold">Today’s goal is done!</h2>
            <p className="m-0 text-[17px] leading-relaxed text-ink-2">{learntText(t)}</p>
            {ui?.goal_done?.text && (
              <div className="flex items-start gap-3 rounded-2xl bg-section px-4 py-3 text-left">
                <Say hi={ui.goal_done} size="sm" />
                <p lang="hi" className="m-0 font-hindi text-[17px] text-ink-2">{ui.goal_done.text}</p>
              </div>
            )}
            {t.streak > 0 && <p className="m-0 font-display font-bold text-streak">{t.streak}-day streak</p>}
            <Button size="lg" onClick={() => setShow(false)}>Thanks, see you tomorrow</Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
