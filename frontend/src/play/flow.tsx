/**
 * What every question screen shares, in a round or in the guided session: the answer bookkeeping
 * (sounds, combo, XP, saving, the Hindi explanation on a miss, a similar question for a retry),
 * the question card, and the feedback sheet.
 */
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { api } from '../kit/api'
import { AiFeedback } from '../kit/AiFeedback'
import { Icon } from '../kit/icons'
import { setProfile } from '../kit/profile'
import { sfx } from '../kit/sound'
import { Button, Panel, Say } from '../kit/ui'
import { stopVoice, useVoice } from '../kit/voice'
import type { Question, RoundKind, Tag } from '../kit/types'
import { QuestionView, type Answer } from '../questions'

const EASY = new Set(['job', 'gap', 'swap', 'highlight'])
const HARD = new Set(['fix', 'transform', 'order'])
const RIGHT_RUN = 4   // this many right in a row: add a harder challenge question
const WRONG_RUN = 2   // this many wrong in a row: the retry is an easier kind of question

export type Next = { again: Question | null; challenge: Question | null }

/** Keeps a round near the sweet spot (most answers right, but not all easy): a run of right
 *  answers brings a harder question from the spares, a run of misses an easier retry. */
export function useAnswerFlow(kind: RoundKind, spares: Question[] = []) {
  const voice = useVoice()
  const pool = useRef(spares)
  const wrongRun = useRef(0)
  const [done, setDone] = useState<Answer | null>(null)
  const [combo, setCombo] = useState(0)
  const [best, setBest] = useState(0)

  const take = (k: number) => { const q = pool.current[k]; pool.current = pool.current.filter((_, j) => j !== k); return q }

  /** Mark an answer. Returns the question to ask again a little later after a first miss (a
   *  similar spare when there is one), and a harder challenge after a run of right answers. */
  const answer = (q: Question, a: Answer, opts: { retry?: boolean; retries?: boolean } = {}): Next => {
    const none = { again: null, challenge: null }
    if (done) return none
    const adapt = opts.retries !== false
    let challenge: Question | null = null
    setDone(a)
    if (a.correct) {
      const c = combo + 1
      wrongRun.current = 0
      setCombo(c)
      setBest(b => Math.max(b, c))
      sfx(c >= 3 && c % 3 === 0 ? 'combo' : 'correct')
      if (adapt && c % RIGHT_RUN === 0) {
        const k = pool.current.findIndex(s => HARD.has(s.type) && s.type !== q.type)
        const k2 = k >= 0 ? k : pool.current.findIndex(s => HARD.has(s.type))
        if (k2 >= 0) challenge = take(k2)
      }
    } else {
      wrongRun.current += 1
      setCombo(0)
      sfx('wrong', 0.45)
      voice.play(q.hi.audio, { auto: true })
    }
    let again: Question | null = null
    if (!a.correct && !opts.retry && adapt) {
      const group = (x: Question) => x.skill.split(':')[1] ?? x.skill
      const easier = wrongRun.current >= WRONG_RUN
        ? pool.current.findIndex(s => EASY.has(s.type) && group(s) === group(q) && s.type !== q.type) : -1
      const k = easier >= 0 ? easier : pool.current.findIndex(s => s.skill === q.skill && s.type === q.type)
      again = k >= 0 ? take(k) : q
    }
    api.answer({ gid: q.gid, kind, correct: a.correct, answer: a.answer, expected: a.expected })
      .then(r => setProfile(r.profile))
      .catch(() => {})
    return { again, challenge }
  }

  const clear = () => { stopVoice(); setDone(null) }
  return { done, combo, best, answer, clear }
}

/** Say what to do (in Hindi) the first time each kind of task shows up. */
export function useTaskVoice(q: Question | undefined) {
  const voice = useVoice()
  const heard = useRef(new Set<string>())
  useEffect(() => {
    const src = q?.task_hi?.audio
    if (!src || heard.current.has(src)) return
    heard.current.add(src)
    return voice.later(src, 450, { auto: true })
  }, [q, voice])
}

/** Enter moves on once a question is answered (typed answers handle their own Enter first). */
export function useEnterToContinue(on: boolean, go: () => void) {
  useEffect(() => {
    if (!on) return
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
      e.preventDefault()
      go()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })
}

/** The question, with at most one small label and a speaker for the Hindi instruction (it plays
 *  by itself the first time each kind of task appears; its text shows when "Show Hindi text" is on). */
export function QuestionCard({ q, retry, challenge, tags, done, onAnswer }: {
  q: Question; retry?: boolean; challenge?: boolean; tags: Record<string, Tag>; done: Answer | null; onAnswer: (a: Answer) => void
}) {
  const label = challenge ? { icon: 'zap', text: 'Challenge: you’re on a run', gold: false }
    : retry ? { icon: 'retry', text: 'Another try', gold: false }
      : q.gem ? { icon: 'sparkles', text: 'Rare find', gold: true } : null
  return (
    <Panel className="relative p-6 sm:p-8" data-qtype={q.type}>
      <div className="mb-3 flex min-h-8 items-start gap-2">
        {label && <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${label.gold ? 'border border-[#5A4E1C] bg-[#2E2A12] text-gold' : 'bg-raised text-ink-2'}`}
          title={label.gold ? 'A rare question with a surprising note. Get it right to keep it in your Gem book.' : undefined}>
          <Icon name={label.icon} size={15} />{label.text}</span>}
        {q.task_hi?.audio && <span className="ml-auto"><Say hi={q.task_hi} size="sm" /></span>}
      </div>
      <QuestionView q={q} tags={tags} done={done} onAnswer={onAnswer} />
    </Panel>
  )
}

/** After an answer: the result, the Hindi explanation (the only one shown), and Continue. Details on request. */
export function Sheet({ q, a, onNext, nextLabel }: { q: Question; a: Answer; onNext: () => void; nextLabel: string }) {
  const ok = a.correct
  const close = !ok && (!!a.near || !!a.feedback?.near_miss)
  const [guessed, setGuessed] = useState(false)
  const [more, setMore] = useState(false)
  const markGuess = () => { setGuessed(true); void api.guess(q.gid).catch(() => setGuessed(false)) }
  const gemWon = ok && !!q.gem
  const [explainGem] = useState(() => gemWon && firstGem())
  return (
    <motion.section initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} aria-live="polite"
      className={`flex flex-col gap-4 rounded-3xl border-2 p-6 ${ok ? 'border-ok bg-ok-bg' : 'border-bad bg-bad-bg'}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={`grid h-9 w-9 place-items-center rounded-full ${ok ? 'bg-ok text-[#062A1B]' : 'bg-bad text-[#2A0A0A]'}`}><Icon name={ok ? 'check' : 'x'} size={18} width={3} /></span>
        <h2 className={`m-0 font-display text-2xl font-bold ${ok ? 'text-[#9EF0C8]' : 'text-[#FFB1B1]'}`}>
          {ok ? 'Correct!' : close ? `So close: ${a.near?.off === 2 ? 'two words' : 'one word'} off` : `Not quite: ${a.expected}`}
        </h2>
      </div>
      {a.near && !ok && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-lg">
          {a.near.words.map((w, k) => (
            <span key={k} className="inline-flex items-center gap-2">
              {w.have ? <span className="text-[#FF9A9A] line-through decoration-2">{w.have}</span> : <span className="text-faint">(missing)</span>}
              <Icon name="arrow" size={14} className="text-faint" />
              {w.want ? <b className="text-[#9EF0C8]">{w.want}</b> : <span className="text-faint">(drop it)</span>}
            </span>
          ))}
          <span className="font-sans text-[15px] text-[#FFE1E1]">· {a.near.expected}</span>
        </div>
      )}
      {gemWon ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          className="flex flex-col gap-2 rounded-2xl border border-[#5A4E1C] bg-[#2E2A12] p-4">
          <div className="flex items-center gap-2 font-display font-bold text-gold"><Icon name="sparkles" size={16} />Gem found{explainGem ? ': gems are rare, and you keep them in Trophies' : ''}</div>
          <div className="flex items-start gap-3"><p lang="hi" className="m-0 flex-1 font-hindi text-[17px] leading-relaxed text-ink">{q.gem!.hi.text}</p><Say hi={q.gem!.hi} size="sm" /></div>
        </motion.div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl bg-black/20 p-4">
          <Say hi={q.hi} />
          <p lang="hi" className={`m-0 font-hindi text-lg leading-relaxed ${ok ? 'text-[#D9FBEA]' : 'text-[#FFE1E1]'}`}>{q.hi.text}</p>
        </div>
      )}
      {a.feedback && more && <AiFeedback fb={a.feedback} />}
      <div className="flex flex-wrap items-center gap-4">
        {ok && (guessed
          ? <span className="text-sm text-[#D9FBEA]">It comes back tomorrow.</span>
          : <button type="button" onClick={markGuess} title="It comes back tomorrow instead of moving up"
              className="text-sm font-semibold text-[#B8F5D6] underline-offset-4 hover:underline">I guessed</button>)}
        {!ok && a.feedback && !more && <button type="button" onClick={() => setMore(true)}
          className="text-sm font-semibold text-[#FFC9C9] underline-offset-4 hover:underline">More detail</button>}
        {!ok && q.gem && <span className="inline-flex items-center gap-1.5 text-sm text-gold"><Icon name="sparkles" size={14} />Get it right next time to keep this gem</span>}
        <Button className="ml-auto" onClick={onNext}>{nextLabel} <span className="opacity-50">↵</span></Button>
      </div>
    </motion.section>
  )
}

/** True only the first time a gem is won (that one gets a short explanation). */
let gemNoted = false
function firstGem(): boolean {
  if (gemNoted) return false
  try {
    if (localStorage.getItem('gq-gem-explained')) return false
    localStorage.setItem('gq-gem-explained', '1')
  } catch { return false }
  gemNoted = true
  return true
}
