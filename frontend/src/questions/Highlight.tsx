import { useState, type CSSProperties } from 'react'
import { motion } from 'framer-motion'
import { Button } from '../kit/ui'
import type { HighlightQ } from '../kit/types'
import { Task, type QProps } from './common'

export function Highlight({ q, tags, done, onAnswer }: QProps<HighlightQ>) {
  const [sel, setSel] = useState<Set<number>>(new Set())
  const find = tags[q.find]
  const targets = new Set(q.s.tokens.map((t, i) => (t.tag === q.find ? i : -1)).filter(i => i >= 0))
  const toggle = (i: number) => { if (!done) setSel(p => { const n = new Set(p); if (n.has(i)) n.delete(i); else n.add(i); return n }) }
  const check = () => {
    const ok = sel.size === targets.size && [...sel].every(i => targets.has(i))
    onAnswer({ correct: ok, answer: [...sel].map(i => q.s.tokens[i].t).join(', ') || '(none)', expected: [...targets].map(i => q.s.tokens[i].t).join(', ') })
  }
  return (
    <div className="flex flex-col gap-6">
      <Task t={q.task_en} hi={q.task_hi} fallback={<>Tap every <b style={{ color: find?.colour }}>{find?.name.toLowerCase()}</b> in the sentence. There {targets.size === 1 ? 'is 1' : `are ${targets.size}`}.</>} />
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-3 font-display text-3xl font-semibold">
        {q.s.tokens.map((t, i) => {
          if (t.punct) return <span key={i} className="-ml-1.5">{t.t}</span>
          const on = sel.has(i), tgt = targets.has(i), c = find?.colour ?? '#FFC93C'
          let style: CSSProperties = {}
          let cls = 'border-transparent hover:bg-raised'
          if (!done && on) style = { borderColor: c, color: c, background: `${c}24` }
          if (done) {
            if (on && tgt) style = { borderColor: '#3DDC97', color: c, background: `${c}24` }
            else if (on) cls = 'border-bad bg-bad-bg text-[#FF9A9A] line-through'
            else if (tgt) style = { borderColor: c, borderStyle: 'dashed', color: c }
            else cls = 'border-transparent opacity-60'
          }
          return (
            <motion.button key={i} type="button" whileTap={{ scale: 0.92 }} disabled={!!done} onClick={() => toggle(i)}
              title={done && t.tag ? tags[t.tag]?.name : undefined} className={`rounded-xl border-2 px-1.5 transition ${cls}`} style={style}>{t.t}</motion.button>
          )
        })}
      </div>
      {!done && <div><Button onClick={check}>Check</Button></div>}
    </div>
  )
}
