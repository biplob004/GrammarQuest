import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { api } from '../kit/api'
import { norm, shuffle, useLlm } from '../kit/hooks'
import { sfx } from '../kit/sound'
import { Button } from '../kit/ui'
import type { OrderQ } from '../kit/types'
import { Task, type QProps } from './common'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Build the sentence: tap tiles in English order. */
export function Order({ q, tags, done, onAnswer }: QProps<OrderQ>) {
  const tiles = useMemo(() => {
    const t = q.tiles.map((x, i) => ({ ...x, i }))
    let s = shuffle(t)
    for (let k = 0; k < 5 && s.every((x, j) => x.i === j); k++) s = shuffle(t)
    return s
  }, [q])
  const [order, setOrder] = useState<number[]>([])
  const [hints, setHints] = useState(true)
  const [busy, setBusy] = useState(false)
  const llm = useLlm()
  const built = order.map(i => q.tiles[i].t)
  const sentence = built.length ? cap(built.join(' ')) : ''
  const check = async () => {
    const expected = cap(q.accept[0])
    if (q.accept.some(a => norm(a) === norm(sentence))) return onAnswer({ correct: true, answer: sentence, expected })
    if (!llm) return onAnswer({ correct: false, answer: sentence, expected })
    setBusy(true)
    try {
      const fb = await api.check({ task: `Arrange all these parts into one correct English sentence: ${q.tiles.map(t => t.t).join(' | ')}`, concept: q.why, answer: sentence, references: q.accept })
      onAnswer({ correct: fb.correct, answer: sentence, expected, feedback: fb })
    } catch { onAnswer({ correct: false, answer: sentence, expected }) }
    setBusy(false)
  }
  const tileStyle = (tag?: string) => (hints && tag && tags[tag] ? { borderColor: `${tags[tag].colour}aa`, color: tags[tag].colour } : undefined)
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Task t={q.task_en} hi={q.task_hi} fallback={<>Tap the parts in English order: who, does what, to what, then the rest.</>} />
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={hints} onChange={e => setHints(e.target.checked)} className="h-4 w-4 accent-[#FFC93C]" /> Colour hints
        </label>
      </div>
      <div className="flex min-h-20 flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-line-2 p-3">
        {order.length === 0 && <span className="text-muted">Your sentence appears here…</span>}
        {order.map((i, k) => (
          <motion.button key={i} layoutId={`tile-${q.gid}-${i}`} type="button" disabled={!!done}
            onClick={() => { setOrder(order.filter((_, j) => j !== k)); sfx('drop', 0.3) }}
            className="min-h-12 rounded-xl border-2 border-line-2 bg-raised px-3 font-display text-xl font-bold" style={tileStyle(q.tiles[i].tag)}>
            {k === 0 ? cap(q.tiles[i].t) : q.tiles[i].t}
          </motion.button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {tiles.filter(t => !order.includes(t.i)).map(t => (
          <motion.button key={t.i} layoutId={`tile-${q.gid}-${t.i}`} type="button" disabled={!!done} whileTap={{ scale: 0.95 }}
            onClick={() => { setOrder([...order, t.i]); sfx('pop', 0.35) }}
            className="min-h-12 rounded-xl border-2 border-line-2 bg-panel px-3 font-display text-xl font-bold shadow-[0_4px_0_rgba(0,0,0,0.25)]" style={tileStyle(t.tag)}>
            {t.t}
          </motion.button>
        ))}
      </div>
      {!done && <div className="flex gap-2">
        <Button onClick={check} disabled={order.length !== q.tiles.length || busy}>{busy ? 'Checking…' : 'Check'}</Button>
        <Button kind="ghost" onClick={() => setOrder([])} disabled={!order.length}>Clear</Button>
      </div>}
    </div>
  )
}
