import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { api } from '../kit/api'
import { FxLayer } from '../kit/fx'
import { GoalWatcher, useToday } from '../kit/goal'
import { Icon } from '../kit/icons'
import { useProfile } from '../kit/profile'
import { setUser, useUser } from '../kit/session'
import { setSetting, useSettings } from '../kit/settings'
import { stopVoice } from '../kit/voice'

export default function Layout({ children, reviewDue = 0 }: { children: ReactNode; reviewDue?: number }) {
  const loc = useLocation()
  const user = useUser()
  const p = useProfile()
  const t = useToday()
  const goal = t?.goal ?? p?.goal
  const s = useSettings()
  const [menu, setMenu] = useState(false)
  // leaving a page or tab silences it; a layout effect runs before the new page schedules its own audio
  useLayoutEffect(() => { stopVoice() }, [loc.pathname, loc.search])
  useEffect(() => { window.scrollTo(0, 0); setMenu(false) }, [loc.pathname])
  useEffect(() => { api.activity('view', loc.pathname + loc.search) }, [loc.pathname, loc.search])

  const tab = ({ isActive }: { isActive: boolean }) =>
    `inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 font-display text-[15px] font-semibold transition ${isActive ? 'bg-raised text-ink shadow-[inset_0_0_0_1px_var(--color-line-2)]' : 'text-muted hover:text-ink'}`

  return (
    <div className="min-h-screen">
      <FxLayer />
      <GoalWatcher />
      <header className="sticky top-0 z-40 border-b border-[#262B52] bg-[#0F1230]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-ink no-underline">
            <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-gold font-display text-lg font-extrabold text-gold-ink shadow-[inset_0_-3px_0_var(--color-gold-edge)]">G</span>
            <span className="hidden font-display text-lg font-bold sm:inline">GrammarQuest</span>
          </Link>
          <nav aria-label="Main" className="flex flex-wrap gap-1">
            <NavLink to="/" end className={tab}><Icon name="target" size={18} /><span className="hidden md:inline">Today</span></NavLink>
            <NavLink to="/review" className={tab}><Icon name="layers" size={18} /><span className="hidden md:inline">Review</span>
              {reviewDue > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1.5 text-xs font-bold text-gold-ink">{reviewDue}</span>}</NavLink>
            <NavLink to="/trophies" className={tab}><Icon name="trophy" size={18} /><span className="hidden md:inline">Trophies</span></NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {p && (
              <>
                {goal && (goal.done
                  ? <Link to="/" title="Today’s goal is done"
                      className="inline-flex items-center gap-1.5 rounded-full border border-ok/40 bg-ok-bg px-3 py-1.5 font-display text-sm font-bold text-ok no-underline">
                      <Icon name="check" size={15} width={3} /><span className="hidden sm:inline">Goal done</span>
                    </Link>
                  : <Link to="/" title={`Today’s goal: ${Math.round(goal.progress * 100)}% done`}
                      className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-raised px-3 py-1.5 font-display text-sm font-bold text-ink-2 no-underline hover:text-ink">
                      <Icon name="target" size={15} className="text-gold" />
                      <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-[#262B52] sm:block">
                        <span className="block h-full rounded-full bg-gold" style={{ width: `${Math.max(4, Math.round(goal.progress * 100))}%` }} />
                      </span>
                      <span className="tabular-nums">{Math.round(goal.progress * 100)}%</span>
                    </Link>)}
                <span title={`${p.streak}-day streak${(t?.counted_today ?? p.counted_today) ? '' : ': finish today’s goal to add today'}`}
                  className={`inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-raised px-3 py-1.5 font-display font-bold ${(t?.counted_today ?? p.counted_today) ? 'text-streak' : 'text-faint'}`}>
                  <Icon name="flame" size={17} />{t?.streak ?? p.streak}<span className="sr-only">-day streak</span>
                </span>
              </>
            )}
            <button onClick={() => setSetting('voice', !s.voice)} aria-pressed={s.voice}
              title={s.voice ? 'Hindi voice is on. Explanations are spoken, and a new clip costs a little AI credit the first time it plays. Tap to turn it off.' : 'Hindi voice is off: nothing is spoken and no AI credit is used for speech. Tap to turn it on.'}
              className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3 font-display text-sm font-bold transition ${s.voice ? 'border-line text-ink-2 hover:text-ink' : 'border-[#5A4E1C] bg-[#2E2A12] text-gold'}`}>
              <Icon name={s.voice ? 'headphones' : 'headphones-off'} size={18} /><span className="hidden sm:inline">{s.voice ? 'Voice on' : 'Voice off'}</span>
            </button>
            <button onClick={() => setSetting('sfx', !s.sfx)} aria-label={s.sfx ? 'Sound effects on' : 'Sound effects off'}
              className="grid h-11 w-11 place-items-center rounded-xl border border-line text-muted hover:text-ink"><Icon name={s.sfx ? 'volume' : 'mute'} /></button>
            <div className="relative">
              <button onClick={() => setMenu(!menu)} aria-label="Settings" aria-expanded={menu}
                className="grid h-11 w-11 place-items-center rounded-xl border border-line text-muted hover:text-ink"><Icon name="sliders" /></button>
              {menu && (
                <div className="absolute right-0 top-13 z-50 w-72 rounded-2xl border border-line bg-panel p-3 text-[15px] shadow-2xl">
                  <div className="mb-2 flex items-center gap-2 border-b border-line px-2 pb-3">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-blue font-display font-bold text-ground">{[...(user ?? '?')][0]?.toUpperCase()}</span>
                    <span className="min-w-0 flex-1 truncate">Playing as <b>{user}</b></span>
                  </div>
                  {([['voice', 'Hindi voice (uses AI credit for new clips)'], ['autoVoice', 'Auto-play explanations'], ['subtitles', 'Show Hindi text'], ['sfx', 'Sound effects']] as const).map(([k, label]) => (
                    <label key={k} className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-2 hover:bg-raised">
                      {label}<input type="checkbox" checked={s[k]} onChange={e => setSetting(k, e.target.checked)} className="h-4 w-4 accent-[#FFC93C]" />
                    </label>
                  ))}
                  <button onClick={() => { stopVoice(); setUser(null) }} className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-ink-2 hover:bg-raised">
                    <Icon name="logout" size={18} />Switch player
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-7 sm:px-6">{children}</main>
    </div>
  )
}

/** A small ring that fills with today's goal. */
export function GoalRing({ value, done, size = 30 }: { value: number; done: boolean; size?: number }) {
  const r = size / 2 - 3, c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#262B52" strokeWidth="4" />
      <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={done ? '#3DDC97' : '#FFC93C'} strokeWidth="4" strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`} strokeDasharray={c} initial={false} animate={{ strokeDashoffset: c * (1 - Math.min(1, value)) }} />
    </svg>
  )
}
