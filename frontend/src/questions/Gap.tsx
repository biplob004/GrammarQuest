import { useState } from 'react'
import type { GapQ } from '../kit/types'
import { Task, WordOption, optState, type QProps } from './common'

export function Gap({ q, done, onAnswer }: QProps<GapQ>) {
  const [picked, setPicked] = useState<string | null>(null)
  const [before, after] = q.s.split('___')
  const shown = done ? q.answer : picked
  const pick = (o: string) => {
    if (done) return
    setPicked(o)
    onAnswer({ correct: o === q.answer, answer: o, expected: q.answer })
  }
  return (
    <div className="flex flex-col gap-6">
      <Task t={q.task_en} hi={q.task_hi} fallback={<>Choose what fits the gap.</>} />
      <p className="m-0 font-display text-3xl font-semibold leading-relaxed sm:text-4xl">
        {before}
        <span className={`mx-1 inline-block min-w-24 rounded-lg border-b-4 px-2 text-center ${done ? 'border-ok text-ok' : shown ? 'border-gold' : 'border-dashed border-faint'}`}>
          {shown ? (shown.startsWith('—') ? '∅' : shown) : ' '}
        </span>
        {after}
      </p>
      <div className="flex flex-wrap gap-3">
        {q.options.map(o => <WordOption key={o} label={o} state={optState(o, q.answer, picked, !!done)} onClick={() => pick(o)} disabled={!!done} />)}
      </div>
    </div>
  )
}
