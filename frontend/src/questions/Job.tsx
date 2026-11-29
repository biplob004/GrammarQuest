import { useState } from 'react'
import { Sentence } from '../kit/Sentence'
import type { JobQ } from '../kit/types'
import { Task, OptionTile, optState, type QProps } from './common'

export function Job({ q, tags, done, onAnswer }: QProps<JobQ>) {
  const [picked, setPicked] = useState<string | null>(null)
  const pick = (o: string) => {
    if (done) return
    setPicked(o)
    onAnswer({ correct: o === q.answer, answer: tags[o]?.name ?? o, expected: tags[q.answer]?.name ?? q.answer })
  }
  return (
    <div className="flex flex-col gap-6">
      <Task t={q.task_en} hi={q.task_hi} fallback={<>What job is the highlighted word doing?</>} />
      <Sentence s={q.s} tags={tags} size="xl" targetTag={done ? q.answer : undefined} />
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        {q.options.map((o, i) => (
          <OptionTile key={o} tag={tags[o]} index={i} state={optState(o, q.answer, picked, !!done)} onClick={() => pick(o)} disabled={!!done} />
        ))}
      </div>
    </div>
  )
}
