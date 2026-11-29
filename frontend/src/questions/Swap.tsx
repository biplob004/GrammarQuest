import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { SwapQ } from '../kit/types'
import { Task, WordOption, optState, type QProps } from './common'

/** Swap test: pick the pronoun that can replace the highlighted noun; then watch it swap in. */
export function Swap({ q, tags, done, onAnswer }: QProps<SwapQ>) {
  const [picked, setPicked] = useState<string | null>(null)
  const pick = (o: string) => {
    if (done) return
    setPicked(o)
    onAnswer({ correct: o === q.answer, answer: o, expected: q.answer })
  }
  const pro = tags.pro?.colour ?? '#B794FF', noun = tags.n?.colour ?? '#5B9BFF'
  return (
    <div className="flex flex-col gap-6">
      <Task t={q.task_en} hi={q.task_hi} fallback={<>Swap test: which pronoun can replace the highlighted words?</>} />
      <div className="flex items-center gap-3">
        <p className="m-0 font-display text-3xl font-semibold leading-relaxed sm:text-4xl">
          {q.s.tokens.map((t, i) => {
            const space = i > 0 && !t.punct ? ' ' : ''
            if (!t.target) return <span key={i}>{space}{t.t}</span>
            const swapped = !!done
            return (
              <span key={i}>{space}
                <AnimatePresence mode="wait">
                  <motion.span key={swapped ? 'after' : 'before'} initial={{ opacity: 0, y: 8, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }}
                    className="inline-block rounded-lg px-1.5 font-bold"
                    style={{ color: swapped ? pro : noun, background: `${swapped ? pro : noun}29`, boxShadow: `inset 0 -4px 0 ${swapped ? pro : noun}` }}>
                    {swapped ? q.answer : t.t}
                  </motion.span>
                </AnimatePresence>
              </span>
            )
          })}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        {q.options.map(o => <WordOption key={o} label={o} state={optState(o, q.answer, picked, !!done)} onClick={() => pick(o)} disabled={!!done} />)}
      </div>
    </div>
  )
}
