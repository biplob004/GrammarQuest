import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { shuffle } from '../kit/hooks'
import { sfx } from '../kit/sound'
import { Icon } from '../kit/icons'
import { Say, TagTile } from '../kit/ui'
import type { SortQ, Tag } from '../kit/types'
import { Task, type QProps } from './common'

type Word = SortQ['words'][number] & { i: number }

const CHIP = 'min-h-12 rounded-xl border-2 bg-raised px-4 font-display text-xl font-bold shadow-[0_4px_0_rgba(0,0,0,0.25)]'

/**
 * Drag each word into the bin for its job (or tap the word, then the bin). A wrong bin shakes and the word
 * stays out, so every slip is fixed on the spot: finishing the sort counts as right. After a slip an (i)
 * button by the instruction lists the slipped words, their right bins and the rule.
 */
export function Sort({ q, tags, done, onAnswer }: QProps<SortQ>) {
  const words = useMemo<Word[]>(() => shuffle(q.words.map((w, i) => ({ ...w, i }))), [q])
  const [placed, setPlaced] = useState<Record<number, string>>({})
  const [sel, setSel] = useState<number | null>(null)
  const [dragging, setDragging] = useState<number | null>(null)
  const [slips, setSlips] = useState<Word[]>([])
  const [info, setInfo] = useState(false)
  const [shake, setShake] = useState<string | null>(null)
  const left = words.filter(w => placed[w.i] === undefined)
  // a small move starts a drag, so a plain tap still selects the word
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const put = (idx: number | null, bin: string) => {
    if (idx === null || done) return
    const w = words.find(x => x.i === idx)!
    if (w.tag === bin) {
      sfx('drop', 0.4)
      const next = { ...placed, [w.i]: bin }
      setPlaced(next)
      setSel(null)
      if (Object.keys(next).length === words.length)
        onAnswer({ correct: true, answer: slips.length ? `sorted; slipped first on: ${slips.map(x => x.t).join(', ')}` : 'all right', expected: 'every word in its bin' })
    } else {
      sfx('wrong', 0.35)
      setShake(bin)
      setTimeout(() => setShake(null), 400)
      if (!slips.some(x => x.i === w.i)) setSlips([...slips, w])
    }
  }
  const onStart = (e: DragStartEvent) => { setDragging(Number(e.active.id)); setSel(null) }
  const onEnd = (e: DragEndEvent) => {
    setDragging(null)
    if (e.over) put(Number(e.active.id), String(e.over.id))
  }
  const held = words.find(w => w.i === dragging)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2">
        <Task t={q.task_en} hi={q.task_hi} fallback={<>Drag each word into the bin for its job. (Or tap a word, then its bin.)</>} />
        {slips.length > 0 && (
          <motion.button type="button" initial={{ scale: 0 }} animate={{ scale: 1 }} onClick={() => setInfo(v => !v)}
            aria-label="Why that bin was wrong" aria-expanded={info}
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border transition ${info ? 'border-gold text-gold' : 'border-line-2 text-muted hover:text-ink'}`}>
            <Icon name="info" size={18} />
          </motion.button>
        )}
      </div>
      <AnimatePresence>
        {info && slips.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="flex flex-col gap-3 rounded-2xl border border-line bg-section p-4">
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {slips.map(w => (
                <span key={w.i} className="inline-flex items-center gap-2 font-display font-bold">
                  {w.t}<Icon name="arrow" size={14} className="text-faint" />
                  <span style={{ color: w.tag ? tags[w.tag]?.colour : undefined }}>{(w.tag && tags[w.tag]?.name) ?? w.tag}</span>
                </span>
              ))}
            </div>
            <div className="flex items-start gap-3">
              <Say hi={q.hi} size="sm" />
              <p lang="hi" className="m-0 font-hindi text-[16px] leading-relaxed text-ink-2">{q.hi.text}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <DndContext sensors={sensors} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setDragging(null)}>
        <div className="flex min-h-16 flex-wrap gap-2 rounded-2xl border border-line bg-section p-4">
          {left.map(w => <WordChip key={w.i} w={w} selected={sel === w.i} hidden={dragging === w.i} disabled={!!done} onTap={() => setSel(w.i)} />)}
          {left.length === 0 && <span className="text-muted">All sorted.</span>}
        </div>
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${q.options.length > 3 ? 150 : 200}px, 1fr))` }}>
          {q.options.map(o => (
            <Bin key={o} id={o} tag={tags[o]} shake={shake === o} onTap={() => put(sel, o)}
              words={words.filter(w => placed[w.i] === o)} />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {held && <div className={`${CHIP} flex cursor-grabbing items-center border-gold ring-4 ring-gold/25`}>{held.t}</div>}
        </DragOverlay>
      </DndContext>
    </div>
  )
}

function WordChip({ w, selected, hidden, disabled, onTap }: { w: Word; selected: boolean; hidden: boolean; disabled: boolean; onTap: () => void }) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: String(w.i), disabled })
  return (
    <button ref={setNodeRef} type="button" {...attributes} {...listeners} onClick={() => !disabled && onTap()}
      aria-label={`${w.t}${selected ? ', selected' : ''}`} aria-pressed={selected}
      className={`${CHIP} cursor-grab touch-none transition active:scale-95 ${selected ? 'border-gold ring-4 ring-gold/25' : 'border-line-2'} ${hidden ? 'opacity-30' : ''}`}>
      {w.t}
    </button>
  )
}

function Bin({ id, tag, shake, words, onTap }: { id: string; tag?: Tag; shake: boolean; words: Word[]; onTap: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <motion.button ref={setNodeRef} type="button" onClick={onTap} animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : { scale: isOver ? 1.03 : 1 }}
      className="flex min-h-32 flex-col gap-2 rounded-2xl border-2 p-3 text-left transition-colors"
      style={{ borderColor: isOver ? tag?.colour : `${tag?.colour}88`, borderStyle: isOver ? 'solid' : 'dashed', background: `${tag?.colour}${isOver ? '2A' : '12'}` }}>
      <span className="flex items-center gap-2 font-display font-bold" style={{ color: tag?.colour }}><TagTile tag={tag} size={28} />{tag?.name}</span>
      <span className="flex flex-wrap gap-1">
        {words.map(w => <span key={w.i} className="rounded-md px-2 py-0.5 text-sm font-bold text-ground" style={{ background: tag?.colour }}>{w.t}</span>)}
      </span>
    </motion.button>
  )
}
