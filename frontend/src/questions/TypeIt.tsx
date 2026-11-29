import { useState } from 'react'
import { api } from '../kit/api'
import { norm, useLlm } from '../kit/hooks'
import { Button } from '../kit/ui'
import type { FixQ, TransformQ } from '../kit/types'
import { nearMiss } from '../kit/worddiff'
import { Task, type QProps } from './common'

/** Fix-it and transform questions: exact match first, then the AI decides for other wordings. */
export function TypeIt({ q, done, onAnswer }: QProps<FixQ | TransformQ>) {
  const fix = q.type === 'fix'
  const [text, setText] = useState(fix ? q.wrong : '')
  const [busy, setBusy] = useState(false)
  const llm = useLlm()
  const check = async () => {
    const t = text.trim()
    if (!t || busy || done) return
    const expected = q.accept[0]
    if (q.accept.some(a => norm(a) === norm(t))) return onAnswer({ correct: true, answer: t, expected })
    if (fix && norm(t) === norm(q.wrong)) return onAnswer({ correct: false, answer: t, expected })
    const near = nearMiss(t, q.accept)
    if (!llm) return onAnswer({ correct: false, answer: t, expected: near?.expected ?? expected, near })
    setBusy(true)
    try {
      const fb = await api.check({ gid: q.gid, answer: t })
      onAnswer({ correct: fb.correct, answer: t, expected: near?.expected ?? expected, feedback: fb, near: fb.correct ? null : near })
    } catch {
      onAnswer({ correct: false, answer: t, expected: near?.expected ?? expected, near })
    }
    setBusy(false)
  }
  return (
    <div className="flex flex-col gap-5">
      {fix ? (
        <>
          <Task t={q.task_en} hi={q.task_hi} fallback={<>This sentence has a mistake. Type the corrected sentence.</>} />
          <p className="m-0 font-display text-3xl font-semibold text-[#FF9A9A]">“{q.wrong}”</p>
        </>
      ) : (
        <>
          <Task t={q.task_en} hi={q.task_hi} fallback={<>{q.prompt}</>} />
          <p lang={/[ऀ-ॿ]/.test(q.source) ? 'hi' : undefined} className="m-0 font-display text-3xl font-semibold">{q.source}</p>
        </>
      )}
      <label className="sr-only" htmlFor={`type-${q.gid}`}>Your answer</label>
      <input id={`type-${q.gid}`} value={text} onChange={e => setText(e.target.value)} disabled={!!done || busy} autoFocus
        onKeyDown={e => { if (e.key === 'Enter' && !done) { e.preventDefault(); e.stopPropagation(); void check() } }}
        className="min-h-14 w-full rounded-2xl border-2 border-line-2 bg-deep px-5 text-xl font-semibold text-ink outline-none focus:border-gold disabled:opacity-70" />
      {!done && <div><Button onClick={check} disabled={busy || !text.trim()}>{busy ? 'Checking…' : 'Check'}</Button></div>}
    </div>
  )
}
