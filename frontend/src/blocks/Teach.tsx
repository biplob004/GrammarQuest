/**
 * Learn: teach before asking anything.
 *
 *   intro (Hindi audio + a few English lines) → coloured samples (tap a word to see why)
 *   → guided finds (tap the word, or Show answer; then everything is coloured and explained)
 *   → then the Rules tab (rules, side by side, watch out, the puzzle)
 *
 * One screen at a time. Nothing here is graded or saved as an answer: it is teaching.
 */
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BlockView } from '.'
import { Icon } from '../kit/icons'
import { Bar, Button, Eyebrow, Panel, Say, TagChip } from '../kit/ui'
import { useVoice } from '../kit/voice'
import { PageGuide } from '../kit/Guide'
import type { Hi, Sent, Tag, TeachFind, TeachSample, UnitPayload, WordWhys } from '../kit/types'

type T = Record<string, Tag>
type Screen = { kind: 'intro' } | { kind: 'sample'; x: TeachSample; n: number } | { kind: 'find'; x: TeachFind; n: number }

const posKey = (unit: string) => `gq-learn-${unit}`
function loadPos(unit: string): number {
  try { return Number(localStorage.getItem(posKey(unit)) || 0) || 0 } catch { return 0 }
}
function savePos(unit: string, i: number) {
  try { localStorage.setItem(posKey(unit), String(i)) } catch { /* ignore */ }
}

export function LearnFlow({ unit, tags, onOpen }: { unit: UnitPayload; tags: T; onOpen: (step: string) => void }) {
  const t = unit.teach
  const screens: Screen[] = [
    { kind: 'intro' },
    ...t.samples.map((x, n) => ({ kind: 'sample' as const, x, n })),
    ...t.find.map((x, n) => ({ kind: 'find' as const, x, n })),
  ]
  const last = screens.length - 1
  // resume where the learner left off; once they reach the end, the next visit starts from the beginning
  const [i, setI] = useState(() => { const p = loadPos(unit.id); return p >= last ? 0 : p })
  const go = (k: number) => {
    const j = Math.max(0, Math.min(last, k))
    setI(j); savePos(unit.id, j >= last ? 0 : j); window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const sc = screens[i]
  const label = sc.kind === 'intro' ? 'What you’ll learn'
    : sc.kind === 'sample' ? `See it · example ${sc.n + 1} of ${t.samples.length}`
      : `Find it · ${sc.n + 1} of ${t.find.length}`

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <Eyebrow className="shrink-0">{label}</Eyebrow>
        <Bar value={(i + 1) / screens.length} colour="#FFC93C" className="h-1.5 flex-1" />
        <span className="text-sm text-faint tabular-nums">{i + 1} / {screens.length}</span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-4">
          {sc.kind === 'intro' && <Intro unit={unit} tags={tags} />}
          {sc.kind === 'sample' && <SampleView x={sc.x} tags={tags} compare={unit.compare} first={sc.n === 0} />}
          {sc.kind === 'find' && <FindView x={sc.x} tags={tags} compare={unit.compare} />}
        </motion.div>
      </AnimatePresence>

      <div className="flex justify-between gap-3">
        {i > 0 ? <Button kind="ghost" onClick={() => go(i - 1)}><Icon name="back" size={18} />Back</Button> : <span />}
        {i < screens.length - 1 && (
          <Button onClick={() => go(i + 1)}>
            {sc.kind === 'intro' ? 'See examples' : screens[i + 1].kind === 'find' && sc.kind === 'sample' ? 'Now find them yourself' : 'Next'}<Icon name="arrow" size={18} />
          </Button>
        )}
        {i === screens.length - 1 && <Button onClick={() => { savePos(unit.id, 0); onOpen('rules') }}>Next: Rules<Icon name="arrow" size={18} /></Button>}
      </div>
    </div>
  )
}

/** Plays a clip shortly after the screen opens (if auto-play is on). */
function useSayOnOpen(src: string | null | undefined) {
  const voice = useVoice()
  useEffect(() => { if (src) return voice.later(src, 400, { auto: true }) }, [src, voice])
}

function Intro({ unit, tags }: { unit: UnitPayload; tags: T }) {
  const t = unit.teach.intro
  useSayOnOpen(t.hi.audio)
  return (
    <Panel className="flex flex-col gap-5 p-7 sm:p-9">
      <div className="flex items-start gap-4">
        <p lang="hi" className="m-0 flex-1 font-hindi text-[19px] leading-relaxed text-ink">{t.hi.text}</p>
        <Say hi={t.hi} />
      </div>
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        {unit.compare.map(c => <TagChip key={c} tag={tags[c]} />)}
      </div>
    </Panel>
  )
}

/** A sentence whose words are buttons. `lit`: colour every word whose tag is in `show`. */
function Words({ s, tags, show, picked, wrong, onTap }: {
  s: Sent; tags: T; show: string[] | null; picked: number | null; wrong?: Set<number>; onTap: (i: number) => void
}) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-4 font-display text-[28px] font-semibold leading-tight sm:text-3xl">
      {s.tokens.map((tk, i) => {
        if (tk.punct) return <span key={i} className="-ml-1.5 text-ink-2">{tk.t}</span>
        const tag = tk.tag ? tags[tk.tag] : undefined
        const lit = !!show && !!tk.tag && show.includes(tk.tag) && !!tag
        const on = picked === i
        const style = lit ? { color: tag!.colour, background: `${tag!.colour}${on ? '33' : '1a'}`, borderColor: on ? tag!.colour : 'transparent' } : undefined
        const cls = lit ? '' : wrong?.has(i) ? 'border-dashed border-line-2 text-muted' : on ? 'border-line-2 bg-raised' : 'border-transparent text-ink hover:bg-raised'
        return (
          <motion.button key={i} type="button" whileTap={{ scale: 0.94 }} onClick={() => onTap(i)}
            className={`inline-flex flex-col items-center rounded-xl border-2 px-1.5 py-0.5 transition ${cls}`} style={style}>
            <span>{tk.t}</span>
            {lit && <span className="mt-0.5 text-[10px] font-bold tracking-[0.08em]">{tag!.short}</span>}
          </motion.button>
        )
      })}
    </div>
  )
}

/** Why one word does its job, in Hindi only (the text says everything), with its speaker. */
function Reason({ word, tag, hi, lead }: { word: string; tag?: Tag; hi: Hi; lead?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-2 rounded-2xl border border-line bg-deep p-4" style={tag ? { borderColor: `${tag.colour}66` } : undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <b className="font-display text-xl" style={{ color: tag?.colour }}>{word}</b>
        {tag && <TagChip tag={tag} />}
        <span className="ml-auto"><Say hi={hi} size="sm" /></span>
      </div>
      <p lang="hi" className="m-0 font-hindi text-[18px] leading-relaxed text-ink">{lead && <b className="mr-1">{lead}</b>}{hi.text}</p>
    </motion.div>
  )
}

/** The Hindi reason for the word at index i, or what its word job means when the content has none. */
function reasonFor(s: Sent, why: WordWhys, tags: T, i: number): { word: string; tag?: Tag; hi: Hi } {
  const tk = s.tokens[i]
  const tag = tk.tag ? tags[tk.tag] : undefined
  const hi = why[String(i)] ?? { text: tag?.job_hi ?? 'ये शब्द sentence में मदद करता है, लेकिन इस unit में हम इसे नहीं सीख रहे।', audio: null }
  return { word: tk.t, tag, hi }
}

function SampleView({ x, tags, compare, first }: { x: TeachSample; tags: T; compare: string[]; first: boolean }) {
  const voice = useVoice()
  const [picked, setPicked] = useState<number | null>(null)
  useSayOnOpen(x.hi.audio)
  const tap = (i: number) => {
    setPicked(i)
    const r = reasonFor(x.s, x.why, tags, i)
    if (r.hi.audio) voice.play(r.hi.audio)
  }
  return (
    <Panel className="flex flex-col gap-5 p-6 sm:p-8">
      <div className="flex flex-wrap items-center gap-2">
        {compare.map(c => <TagChip key={c} tag={tags[c]} />)}
        <span className="ml-auto"><Say hi={x.hi} size="sm" /></span>
      </div>
      <Words s={x.s} tags={tags} show={compare} picked={picked} onTap={tap} />
      {picked === null
        ? <p className="m-0 inline-flex items-center gap-2 text-[15px] text-muted"><Icon name="info" size={16} />{first ? 'Tap any coloured word to see why it is that kind of word.' : 'Tap a coloured word to see why.'}</p>
        : <Reason key={picked} {...reasonFor(x.s, x.why, tags, picked)} />}
      <div className="flex items-start gap-3 border-t border-line pt-4">
        <p lang="hi" className="m-0 flex-1 font-hindi text-[16px] leading-relaxed text-ink-2">{x.hi.text}</p>
      </div>
    </Panel>
  )
}

function FindView({ x, tags, compare }: { x: TeachFind; tags: T; compare: string[] }) {
  const voice = useVoice()
  const tag = tags[x.find]
  const targets = x.s.tokens.map((tk, i) => (tk.tag === x.find ? i : -1)).filter(i => i >= 0)
  const [found, setFound] = useState<Set<number>>(new Set())
  const [missed, setMissed] = useState<Set<number>>(new Set())
  const [picked, setPicked] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  useSayOnOpen(x.hint.audio)

  const reveal = () => { setOpen(true); setPicked(null); voice.play(x.hi.audio) }
  const tap = (i: number) => {
    setPicked(i)
    if (open) { const r = reasonFor(x.s, x.why, tags, i); if (r.hi.audio) voice.play(r.hi.audio); return }
    const tk = x.s.tokens[i]
    if (tk.tag === x.find) {
      const f = new Set(found).add(i)
      setFound(f)
      if (f.size === targets.length) { setOpen(true); setPicked(null); voice.play(x.hi.audio) }
      else { const r = reasonFor(x.s, x.why, tags, i); if (r.hi.audio) voice.play(r.hi.audio) }
    } else {
      setMissed(new Set(missed).add(i))
      const r = reasonFor(x.s, x.why, tags, i)
      if (r.hi.audio) voice.play(r.hi.audio)
    }
  }
  const n = targets.length
  const name = tag?.name.toLowerCase() ?? x.find
  const left = n - found.size
  const r = picked !== null ? reasonFor(x.s, x.why, tags, picked) : null
  const pickedRight = picked !== null && x.s.tokens[picked].tag === x.find

  return (
    <Panel className="flex flex-col gap-5 p-6 sm:p-8">
      <div className="flex flex-col gap-2 rounded-2xl bg-deep p-4">
        <div className="flex items-start gap-3">
          <h2 className="m-0 flex-1 font-display text-2xl font-bold">
            Tap {n === 1 ? 'the' : 'every'} <span style={{ color: tag?.colour }}>{name}</span> in this sentence
            <span className="font-sans text-base font-normal text-muted"> ({n === 1 ? 'there is 1' : `there are ${n}`})</span>
          </h2>
          <Say hi={x.hint} size="sm" />
        </div>
        <p lang="hi" className="m-0 inline-flex items-start gap-2 font-hindi text-[18px] leading-relaxed text-ink-2"><Icon name="bulb" size={18} className="mt-1 shrink-0 text-gold" />{x.hint.text}</p>
      </div>

      {open
        ? <Words s={x.s} tags={tags} show={compare} picked={picked} onTap={tap} />
        : <FindWords s={x.s} found={found} missed={missed} colour={tag?.colour ?? '#FFC93C'} onTap={tap} />}

      {!open && r && (
        pickedRight
          ? <p lang="hi" className="m-0 font-hindi text-[18px] text-ok">हाँ, “{r.word}” एक {tag?.name ?? name} है। {left > 0 ? `${left} और ढूँढिए।` : ''}</p>
          : <Reason key={picked} word={r.word} tag={r.tag} hi={r.hi} lead="ये नहीं।" />
      )}

      {!open && (
        <div className="flex flex-wrap items-center gap-3">
          <Button kind="soft" onClick={reveal}><Icon name="eye" size={17} />Show answer</Button>
          {found.size > 0 && <span className="text-sm text-muted">{found.size} of {n} found</span>}
        </div>
      )}

      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col gap-3">
          {found.size === n && <p className="m-0 inline-flex items-center gap-2 font-display text-lg font-bold text-ok"><Icon name="check" width={3} size={18} />You found {n === 1 ? 'it' : 'them all'}.</p>}
          {picked !== null && r
            ? <Reason key={picked} {...r} />
            : targets.map(i => <Reason key={i} {...reasonFor(x.s, x.why, tags, i)} />)}
          <div className="flex items-start gap-3 rounded-2xl border border-line p-4">
            <p lang="hi" className="m-0 flex-1 font-hindi text-[16px] leading-relaxed text-ink-2">{x.hi.text}</p>
            <Say hi={x.hi} size="sm" />
          </div>
          <p className="m-0 text-sm text-muted">Tap any coloured word to see why.</p>
        </motion.div>
      )}
    </Panel>
  )
}

/** Before the answer: plain words; found ones take the tag's colour, wrong taps are only dashed. */
function FindWords({ s, found, missed, colour, onTap }: { s: Sent; found: Set<number>; missed: Set<number>; colour: string; onTap: (i: number) => void }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-4 font-display text-[28px] font-semibold leading-tight sm:text-3xl">
      {s.tokens.map((tk, i) => {
        if (tk.punct) return <span key={i} className="-ml-1.5 text-ink-2">{tk.t}</span>
        const on = found.has(i)
        return (
          <motion.button key={i} type="button" whileTap={{ scale: 0.94 }} onClick={() => onTap(i)} disabled={on}
            className={`rounded-xl border-2 px-1.5 py-0.5 transition disabled:cursor-default ${on ? '' : missed.has(i) ? 'border-dashed border-line-2 text-muted' : 'border-transparent text-ink hover:bg-raised'}`}
            style={on ? { color: colour, background: `${colour}24`, borderColor: colour } : undefined}>{tk.t}</motion.button>
        )
      })}
    </div>
  )
}

/** The Rules tab: the rule cards, side-by-side cards and "Watch out", then the puzzle as "Try it". */
export function RulesPage({ unit, tags }: { unit: UnitPayload; tags: T }) {
  const s = unit.steps
  return (
    <div className="flex flex-col gap-5">
      <PageGuide step="rules" />
      {[...s.concept, ...s.compare].map((b, k) => <BlockView key={k} b={b} tags={tags} />)}
      {s.hook.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 font-display text-sm font-semibold uppercase tracking-[0.1em] text-faint">Try it</h2>
          {s.hook.map((b, k) => <BlockView key={k} b={b} tags={tags} />)}
        </section>
      )}
    </div>
  )
}
