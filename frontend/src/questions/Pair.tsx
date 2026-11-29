import { useState } from 'react'
import { Sentence } from '../kit/Sentence'
import { Button } from '../kit/ui'
import type { PairQ, Sent } from '../kit/types'
import { Task, OptionTile, optState, type QProps } from './common'

export function Pair({ q, tags, done, onAnswer }: QProps<PairQ>) {
  const [a, setA] = useState<string | null>(null)
  const [b, setB] = useState<string | null>(null)
  const check = () => {
    if (!a || !b) return
    onAnswer({
      correct: a === q.a_answer && b === q.b_answer,
      answer: `${tags[a]?.name} / ${tags[b]?.name}`,
      expected: `${tags[q.a_answer]?.name} / ${tags[q.b_answer]?.name}`,
    })
  }
  const row = (s: Sent, answer: string, picked: string | null, set: (x: string) => void) => (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-section p-4">
      <Sentence s={s} tags={tags} size="lg" targetTag={done ? answer : undefined} />
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        {q.options.map(o => <OptionTile key={o} compact tag={tags[o]} state={optState(o, answer, picked, !!done)} onClick={() => !done && set(o)} disabled={!!done} />)}
      </div>
    </div>
  )
  return (
    <div className="flex flex-col gap-5">
      <Task t={q.task_en} hi={q.task_hi} fallback={<>Same word, different job. Label the word in each sentence.</>} />
      {row(q.a, q.a_answer, a, setA)}
      {row(q.b, q.b_answer, b, setB)}
      {!done && <div><Button onClick={check} disabled={!a || !b}>Check</Button></div>}
    </div>
  )
}
