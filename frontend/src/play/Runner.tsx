import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { api } from '../kit/api'
import { useTags } from '../kit/data'
import { Icon } from '../kit/icons'
import { setProfile } from '../kit/profile'
import { sfx } from '../kit/sound'
import { Loading, Segments } from '../kit/ui'
import { stopVoice } from '../kit/voice'
import type { Question, Round, RoundRes } from '../kit/types'
import type { Answer } from '../questions'
import { setChatFocus } from '../kit/chatFocus'
import { Results } from './Results'
import { QuestionCard, Sheet, useAnswerFlow, useEnterToContinue, useTaskVoice } from './flow'

type Slot = { q: Question; retry?: boolean; challenge?: boolean }

/**
 * One round: questions one at a time, an explanation after each answer (Hindi auto-plays when
 * wrong), a similar question slotted in two turns after a miss (unless `retries` is off, as in
 * the unit exam), then the results screen.
 */
export function Runner({ round, onExit, onAgain, retries = true, heading }: {
  round: Round; onExit: () => void; onAgain?: () => void; retries?: boolean; heading?: string
}) {
  const tags = useTags()
  const flow = useAnswerFlow(round.kind, round.spares)
  const [queue, setQueue] = useState<Slot[]>(() => round.items.map(q => ({ q })))
  const [i, setI] = useState(0)
  const [first, setFirst] = useState<Record<string, boolean>>({})
  const [marks, setMarks] = useState<Record<number, boolean>>({})
  const [result, setResult] = useState<RoundRes | null>(null)
  const [retryRound, setRetryRound] = useState<Round | null>(null)
  const sent = useRef(false)
  const finished = i >= queue.length
  const slot = queue[i]
  const done = flow.done
  useEffect(() => { setChatFocus(slot ? { gid: slot.q.gid, answered: !!done, answer: done?.answer, correct: done?.correct } : null) }, [slot, done])
  useEffect(() => () => setChatFocus(null), [])
  useTaskVoice(slot?.q)

  const answer = (a: Answer) => {
    if (done) return
    const { again, challenge } = flow.answer(slot.q, a, { retry: slot.retry, retries })
    setMarks(m => ({ ...m, [i]: a.correct }))
    if (!slot.retry && !slot.challenge) setFirst(f => ({ ...f, [slot.q.gid]: a.correct }))
    setQueue(qs => {
      const n = [...qs]
      if (challenge) n.splice(i + 1, 0, { q: challenge, challenge: true })
      if (again) n.splice(Math.min(i + 3, n.length), 0, { q: again, retry: true })
      return n
    })
  }

  const next = () => { flow.clear(); setI(n => n + 1); sfx('step', 0.25) }
  useEnterToContinue(!!done, next)

  useEffect(() => {
    if (!finished || sent.current) return
    sent.current = true
    api.finish(round.kind, Object.entries(first).map(([gid, correct]) => ({ gid, correct })))
      .then(r => { setResult(r); if (r.profile) setProfile(r.profile) }).catch(() => setResult({ units: {}, unlocked: [] }))
  }, [finished, first, round.kind])

  if (retryRound) return <Runner round={retryRound} onExit={onExit} onAgain={onAgain} />
  if (finished) {
    if (!result) return <Loading />
    const originals = round.items
    return <Results round={round} first={first} result={result} best={flow.best} heading={heading}
      onRetry={() => setRetryRound({ kind: 'mistakes', unit: round.unit, items: originals.filter(q => first[q.gid] === false), spares: [] })}
      onAgain={onAgain} onExit={onExit} />
  }

  const states = queue.map((_, k) => k < i ? (marks[k] ? 'right' : 'wrong') : k === i ? 'now' : 'todo') as ('right' | 'wrong' | 'now' | 'todo')[]

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex items-center gap-4">
        <button onClick={() => { stopVoice(); onExit() }} aria-label="Leave this round"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line text-muted hover:bg-raised"><Icon name="x" /></button>
        <Segments states={states} />
        <Combo n={flow.combo} />
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={`${slot.q.gid}-${i}`} initial={{ x: 50, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -50, opacity: 0 }}
          transition={{ type: 'spring', bounce: 0.25, duration: 0.4 }}>
          <QuestionCard q={slot.q} retry={slot.retry} challenge={slot.challenge} tags={tags} done={done} onAnswer={answer} />
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {done && <Sheet q={slot.q} a={done} onNext={next}
          nextLabel={i + 1 >= queue.length ? 'See results' : 'Continue'} />}
      </AnimatePresence>
    </div>
  )
}

export function Combo({ n }: { n: number }) {
  return (
    <AnimatePresence>
      {n >= 2 && (
        <motion.span key={n} initial={{ scale: 1.5 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#2B1E1A] px-3 py-1.5 font-display font-bold text-streak">
          <Icon name="flame" size={16} />Combo {n}
        </motion.span>
      )}
    </AnimatePresence>
  )
}
