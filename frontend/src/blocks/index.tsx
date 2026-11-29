import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Sentence } from '../kit/Sentence'
import { shuffle } from '../kit/hooks'
import { Icon } from '../kit/icons'
import { sfx } from '../kit/sound'
import { Button, Panel, Say, TagChip, TagTile } from '../kit/ui'
import { useVoice } from '../kit/voice'
import { ChooserView, CounterView, FlipView, MorphView, TimelineView } from './forms'
import type {
  Block, HookBlock, L1OrderBlock, LensesBlock, MachineBlock, PairsBlock, RuleBlock, SwapBlock, Tag, TrapsBlock,
} from '../kit/types'

type T = Record<string, Tag>

/** Renders any lesson block. Each block type is its own small teaching interaction. */
export function BlockView({ b, tags }: { b: Block; tags: T }) {
  switch (b.type) {
    case 'hook': return <HookView b={b} />
    case 'rule': return <RuleView b={b} tags={tags} />
    case 'lenses': return <LensesView b={b} tags={tags} />
    case 'swap': return <SwapView b={b} tags={tags} />
    case 'pairs': return <PairsView b={b} tags={tags} />
    case 'traps': return <TrapsView b={b} />
    case 'machine': return <MachineView b={b} tags={tags} />
    case 'l1order': return <L1OrderView b={b} tags={tags} />
    case 'chooser': return <ChooserView b={b} />
    case 'timeline': return <TimelineView b={b} tags={tags} />
    case 'morph': return <MorphView b={b} />
    case 'flip': return <FlipView b={b} tags={tags} />
    case 'counter': return <CounterView b={b} tags={tags} />
  }
}

/** A card's title and its Hindi explanation (the only explanation shown; English notes are not). */
export function Head({ title, hi }: { title: string; hi?: { text: string; audio: string | null } }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <h2 className="m-0 font-display text-2xl font-bold">{title}</h2>
        <span className="ml-auto"><Say hi={hi} /></span>
      </div>
      {hi?.text && <p lang="hi" className="m-0 font-hindi text-[18px] leading-relaxed text-ink-2">{hi.text}</p>}
    </div>
  )
}

/** The opening puzzle. The learner commits to a guess first (taps the words they think are wrong),
 *  then sees what they found: the gap they feel is what makes the rule stick. */
function HookView({ b }: { b: HookBlock }) {
  const voice = useVoice()
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState<Set<number>>(new Set())
  const spot = b.mode === 'spot' && b.words?.length > 0
  const targets = new Set(b.wrong_words ?? [])
  const found = [...sel].filter(i => targets.has(i)).length
  const toggle = (i: number) => { if (!open) setSel(p => { const n = new Set(p); if (n.has(i)) n.delete(i); else n.add(i); return n }) }
  const reveal = () => {
    setOpen(true)
    sfx(spot && found === targets.size && sel.size === targets.size ? 'correct' : 'pop', 0.4)
    voice.play(b.hi?.audio, { auto: true })
  }
  return (
    <Panel className="flex flex-col gap-5 p-7">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#2E2A12] text-gold"><Icon name="bulb" size={22} /></span>
        <h2 className="m-0 flex-1 font-display text-2xl font-bold">{b.question}</h2>
        <Say hi={b.question_hi} />
      </div>
      {b.question_hi?.text && <p lang="hi" className="m-0 font-hindi text-[18px] leading-relaxed text-ink-2">{b.question_hi.text}</p>}
      {spot ? (
        <div className="flex flex-wrap items-baseline gap-x-1 gap-y-3 rounded-2xl border border-line bg-deep p-5 font-display text-2xl font-semibold">
          {b.words.map((w, i) => {
            const on = sel.has(i), tgt = targets.has(i)
            let cls = on ? 'border-gold bg-[#2E2A12] text-gold' : 'border-transparent text-ink hover:bg-raised'
            if (open) cls = on && tgt ? 'border-ok bg-ok-bg text-[#9EF0C8]'
              : tgt ? 'border-dashed border-bad text-[#FFB1B1]'
                : on ? 'border-transparent text-faint line-through' : 'border-transparent text-ink-2'
            return (
              <motion.button key={i} type="button" whileTap={{ scale: 0.92 }} disabled={open} onClick={() => toggle(i)}
                aria-pressed={on} className={`rounded-xl border-2 px-1.5 transition disabled:cursor-default ${cls}`}>{w}</motion.button>
            )
          })}
        </div>
      ) : (
        <p className="m-0 rounded-2xl border border-bad/50 bg-bad-bg p-5 font-display text-2xl font-semibold text-[#FFB1B1]">“{b.wrong}”</p>
      )}
      {!open ? (
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={reveal} disabled={spot && sel.size === 0}>{spot ? 'Check my guess' : 'Show the fix'}</Button>
          <span className="text-[15px] text-muted">{spot ? (sel.size ? `${sel.size} picked` : 'Tap the words you think are wrong.') : 'Say it the English way in your head first.'}</span>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4">
          {spot && (
            <p className="m-0 font-display text-lg font-bold text-ink-2">
              You found {found} of {targets.size}{found === targets.size && sel.size === found ? '. Spot on.' : found ? '. This unit fills in the rest.' : '. That is what this unit is for.'}
            </p>
          )}
          <p className="m-0 rounded-2xl border border-ok/50 bg-ok-bg p-5 font-display text-2xl font-semibold text-[#9EF0C8]">“{b.right}”</p>
          <div className="flex items-start gap-3">
            <p lang="hi" className="m-0 flex-1 font-hindi text-[18px] leading-relaxed text-ink-2">{b.hi?.text}</p>
            <Say hi={b.hi} />
          </div>
        </motion.div>
      )}
    </Panel>
  )
}

function RuleView({ b, tags }: { b: RuleBlock; tags: T }) {
  return (
    <Panel className="flex flex-col gap-5 p-7">
      <Head title={b.title} hi={b.hi} />
      {b.sentences.length > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl border border-line bg-deep p-5">
          {b.sentences.map((s, i) => <div key={i}><Sentence s={s} tags={tags} show="xray" labels size="lg" /></div>)}
        </div>
      )}
    </Panel>
  )
}

function LensesView({ b, tags }: { b: LensesBlock; tags: T }) {
  return (
    <div className="flex flex-col gap-4">
      <Head title={b.title} hi={b.hi} />
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        {b.items.map((it, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
            <Panel className="flex h-full flex-col gap-4 p-6">
              <div className="flex items-center gap-3">
                <TagTile tag={tags[it.tag]} />
                <div>
                  <div className="font-display text-xl font-bold" style={{ color: tags[it.tag]?.colour }}>{tags[it.tag]?.name}</div>
                </div>
              </div>
              <Sentence s={it.s} tags={tags} show={[it.tag]} size="lg" />
            </Panel>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function Chips({ s, tags }: { s: { tokens: { t: string; tag?: string; punct?: boolean }[] }; tags: T }) {
  return (
    <>{s.tokens.filter(t => !t.punct).map((t, i) => {
      const c = t.tag ? tags[t.tag]?.colour : undefined
      return (
        <motion.span key={`${t.t}-${i}`} layout initial={{ opacity: 0, y: 6, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          className="rounded-2xl border-2 px-4 py-2 font-display text-2xl font-bold"
          style={c ? { borderColor: c, color: c, background: `${c}24` } : { borderColor: '#363C6B', color: '#A9AED8' }}>{t.t}</motion.span>
      )
    })}</>
  )
}

function SwapView({ b, tags }: { b: SwapBlock; tags: T }) {
  const [after, setAfter] = useState(false)
  return (
    <Panel className="flex flex-col gap-5 p-7">
      <Head title={b.title} hi={b.hi} />
      <div className="flex min-h-24 flex-wrap items-center gap-2.5 rounded-2xl border border-line bg-deep p-5">
        <AnimatePresence mode="popLayout"><Chips key={after ? 'a' : 'b'} s={after ? b.after : b.before} tags={tags} /></AnimatePresence>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button kind="soft" onClick={() => { setAfter(!after); sfx('pop', 0.4) }}><Icon name="swap" size={18} />{after ? 'Swap back' : 'Swap the nouns'}</Button>
        {!after && <span lang="hi" className="font-hindi text-[16px] text-muted">Button दबाइए और देखिए, हर नाम की जगह pronoun कैसे आता है।</span>}
      </div>
    </Panel>
  )
}

function PairsView({ b, tags }: { b: PairsBlock; tags: T }) {
  return (
    <Panel className="flex flex-col gap-4 p-7">
      <Head title={b.title} hi={b.hi} />
      <div className="flex flex-col gap-3">
        {b.items.map((p, i) => (
          <div key={i} className="flex flex-wrap items-center gap-3 rounded-2xl border border-section bg-section px-4 py-3">
            <Sentence s={p.s} tags={tags} targetTag={p.answer} />
            <span className="ml-auto"><TagChip tag={tags[p.answer]} /></span>
          </div>
        ))}
      </div>
    </Panel>
  )
}

function TrapsView({ b }: { b: TrapsBlock }) {
  return (
    <Panel className="flex flex-col gap-4 p-7">
      <h2 className="m-0 flex items-center gap-3 font-display text-2xl font-bold"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#2B1520] text-[#FF8A8A]"><Icon name="alert" size={20} /></span>{b.title}</h2>
      {b.items.map((t, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-2xl border border-section bg-section p-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg">
            <span className="text-[#FF9A9A] line-through decoration-2">{t.wrong}</span>
            <Icon name="arrow" size={16} className="text-faint" />
            <span className="font-semibold text-[#9EF0C8]">{t.right}</span>
            <span className="ml-auto"><Say hi={t.hi} size="sm" /></span>
          </div>
          <p lang="hi" className="m-0 font-hindi text-[17px] leading-relaxed text-ink-2">{t.hi.text}</p>
        </div>
      ))}
    </Panel>
  )
}

function MachineView({ b, tags }: { b: MachineBlock; tags: T }) {
  const pool = useMemo(() => shuffle(b.chunks.map((c, i) => ({ ...c, i }))), [b])
  const [filled, setFilled] = useState<number[]>([])
  const [bounce, setBounce] = useState<number | null>(null)
  const complete = filled.length === b.chunks.length
  const tap = (i: number) => {
    if (complete) return
    if (i === filled.length) { setFilled([...filled, i]); sfx(filled.length + 1 === b.chunks.length ? 'correct' : 'drop', 0.4) }
    else { setBounce(i); sfx('wrong', 0.3); setTimeout(() => setBounce(null), 400) }
  }
  return (
    <Panel className="flex flex-col gap-5 p-7">
      <Head title={b.title} hi={b.hi} />
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${b.chunks.length}, minmax(0, 1fr))` }}>
        {b.chunks.map((c, k) => {
          const tag = c.tag ? tags[c.tag] : undefined
          const got = filled.includes(k)
          return (
            <div key={k} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-2 text-center"
              style={{ borderColor: `${tag?.colour}88`, background: got ? `${tag?.colour}24` : 'transparent' }}>
              <span className="text-xs font-bold tracking-[0.08em]" style={{ color: tag?.colour }}>{tag?.name.toUpperCase()}</span>
              {got && <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="font-display text-lg font-bold" style={{ color: tag?.colour }}>{c.t}</motion.span>}
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {pool.filter(c => !filled.includes(c.i)).map(c => (
          <motion.button key={c.i} type="button" onClick={() => tap(c.i)} animate={bounce === c.i ? { x: [0, -8, 8, -5, 5, 0] } : {}}
            className="min-h-12 rounded-xl border-2 border-line-2 bg-raised px-4 font-display text-xl font-bold shadow-[0_4px_0_rgba(0,0,0,0.25)]">{c.t}</motion.button>
        ))}
        {complete && <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-ok"><Icon name="check" width={3} />English order!</span>}
        {filled.length > 0 && <Button kind="ghost" className="ml-auto" onClick={() => setFilled([])}>Reset</Button>}
      </div>
    </Panel>
  )
}

function L1OrderView({ b, tags }: { b: L1OrderBlock; tags: T }) {
  return (
    <Panel className="flex flex-col gap-5 p-7">
      <Head title={b.title} hi={b.hi} />
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-deep p-5">
          <span className="text-xs font-bold tracking-[0.1em] text-faint">HINDI</span>
          <Sentence s={b.hindi} tags={tags} show="xray" labels size="lg" lang="hi" className="font-hindi" />
        </div>
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-deep p-5">
          <span className="text-xs font-bold tracking-[0.1em] text-faint">ENGLISH</span>
          <Sentence s={b.english} tags={tags} show="xray" labels size="lg" />
        </div>
      </div>
    </Panel>
  )
}
