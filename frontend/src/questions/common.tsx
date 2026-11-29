import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Icon } from '../kit/icons'
import { TagTile } from '../kit/ui'
import type { Feedback, Tag } from '../kit/types'
import type { NearMiss } from '../kit/worddiff'

/** `near`: a wrong typed answer that is only a word or two off (still wrong, just closer). */
export type Answer = { correct: boolean; answer: string; expected: string; feedback?: Feedback; near?: NearMiss | null }
export type QProps<Q> = { q: Q; tags: Record<string, Tag>; done: Answer | null; onAnswer: (a: Answer) => void }
export type OptState = 'idle' | 'picked' | 'right' | 'wrong' | 'dim'

export function Ask({ children }: { children: ReactNode }) {
  return <p className="m-0 text-base text-muted">{children}</p>
}

/** The task in one short English line (bold); the Hindi below explains what is asked and how to decide. */
export function Task({ t, hi, fallback }: { t?: { do: string }; hi?: { text: string }; fallback?: ReactNode }) {
  if (!t?.do) return <Ask>{fallback}</Ask>
  return (
    <div className="flex flex-col gap-1.5">
      <p className="m-0 text-[17px] font-semibold leading-snug text-ink">{t.do}</p>
      {hi?.text && <p lang="hi" className="m-0 font-hindi text-[16px] leading-relaxed text-ink-2">{hi.text}</p>}
    </div>
  )
}

export function Badge({ ok }: { ok: boolean }) {
  return (
    <span className={`absolute -right-2.5 -top-2.5 grid h-7 w-7 place-items-center rounded-full ${ok ? 'bg-ok text-[#062A1B]' : 'bg-bad text-[#2A0A0A]'}`}>
      <Icon name={ok ? 'check' : 'x'} size={15} width={3} />
    </span>
  )
}

const RING: Record<OptState, string> = {
  idle: 'border-line bg-panel hover:border-line-2 hover:bg-raised',
  picked: 'border-gold bg-raised',
  right: 'border-ok bg-ok-bg',
  wrong: 'border-bad bg-bad-bg',
  dim: 'border-section bg-section opacity-45',
}

/** A big answer tile for a part of speech or sentence role. */
export function OptionTile({ tag, index, state, onClick, disabled, compact = false }: {
  tag?: Tag; index?: number; state: OptState; onClick: () => void; disabled?: boolean; compact?: boolean
}) {
  return (
    <motion.button type="button" onClick={onClick} disabled={disabled} whileTap={{ scale: 0.97 }}
      animate={state === 'wrong' ? { x: [0, -6, 6, -4, 4, 0] } : {}}
      className={`relative flex items-center gap-3 rounded-2xl border-2 text-left shadow-[0_5px_0_rgba(0,0,0,0.25)] transition disabled:cursor-default ${compact ? 'min-h-14 px-3 py-2' : 'min-h-20 px-4 py-3'} ${RING[state]}`}>
      <TagTile tag={tag} size={compact ? 34 : 46} />
      <span className="flex min-w-0 flex-col">
        <span className={`font-display font-bold ${compact ? 'text-base' : 'text-xl'}`} style={{ color: tag?.colour }}>{tag?.name ?? '?'}</span>
        {!compact && <span lang="hi" className="font-hindi text-[14px] text-muted">{tag?.ask_hi}</span>}
      </span>
      {index !== undefined && !compact && <span className="ml-auto text-xs font-bold text-faint">{index + 1}</span>}
      {state === 'right' && <Badge ok />}
      {state === 'wrong' && <Badge ok={false} />}
    </motion.button>
  )
}

export function optState(o: string, answer: string, picked: string | null, done: boolean): OptState {
  if (!done) return o === picked ? 'picked' : 'idle'
  if (o === answer) return 'right'
  if (o === picked) return 'wrong'
  return 'dim'
}

/** A word-sized answer button (pronouns, gap words). */
export function WordOption({ label, state, onClick, disabled }: { label: string; state: OptState; onClick: () => void; disabled?: boolean }) {
  const nothing = label.startsWith('—')
  return (
    <motion.button type="button" onClick={onClick} disabled={disabled} whileTap={{ scale: 0.96 }}
      animate={state === 'wrong' ? { x: [0, -6, 6, -4, 4, 0] } : {}}
      className={`relative min-h-14 rounded-2xl border-2 px-5 font-display text-xl font-bold shadow-[0_5px_0_rgba(0,0,0,0.25)] transition disabled:cursor-default ${RING[state]}`}>
      {nothing ? <span title="no word needed">∅ <span className="text-sm font-semibold text-muted">nothing</span></span> : label}
      {state === 'right' && <Badge ok />}
      {state === 'wrong' && <Badge ok={false} />}
    </motion.button>
  )
}
