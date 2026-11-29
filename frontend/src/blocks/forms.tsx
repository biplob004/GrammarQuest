/** Lesson blocks for verb forms and noun kinds (Units 1.5–1.9). Each one is a small whiteboard
 *  interaction for its topic: pick a subject and watch the verb change; put a sentence on a time
 *  line; flip a word through its forms; turn a statement into a question; count things. */
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Sentence } from '../kit/Sentence'
import { Icon } from '../kit/icons'
import { sfx } from '../kit/sound'
import { Button, Panel, Say, TagChip } from '../kit/ui'
import { useVoice } from '../kit/voice'
import type { ChooserBlock, CounterBlock, FlipBlock, MorphBlock, Sent, Tag, TimelineBlock, When } from '../kit/types'
import { Head } from './index'

type T = Record<string, Tag>

const pill = (on: boolean) =>
  `min-h-12 rounded-xl border-2 px-4 font-display text-xl font-bold transition ${on ? 'border-gold bg-[#2E2A12] text-gold' : 'border-line-2 bg-raised text-ink hover:border-gold/60'}`

/** 1.5: tap a subject; each column shows the verb form that goes with it. */
export function ChooserView({ b }: { b: ChooserBlock }) {
  const [who, setWho] = useState(b.subjects[0])
  return (
    <Panel className="flex flex-col gap-5 p-7">
      <Head title={b.title} hi={b.hi} />
      <div role="radiogroup" aria-label="Who?" className="flex flex-wrap gap-2">
        {b.subjects.map(s => (
          <button key={s} type="button" role="radio" aria-checked={who === s} onClick={() => setWho(s)} className={pill(who === s)}>{s}</button>
        ))}
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        {b.columns.map(c => (
          <div key={c.label} className="flex flex-col gap-2 rounded-2xl border border-line bg-deep p-5">
            <span className="text-xs font-bold tracking-[0.1em] text-faint">{c.label.toUpperCase()}</span>
            <p className="m-0 font-display text-2xl font-semibold">
              {who}{' '}
              <AnimatePresence mode="popLayout">
                <motion.span key={c.forms[who]} initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
                  className="inline-block rounded-lg bg-[#2E2A12] px-1.5 font-bold text-gold">{c.forms[who]}</motion.span>
              </AnimatePresence>
              {c.after ? ` ${c.after}` : ''}
            </p>
          </div>
        ))}
      </div>
    </Panel>
  )
}

const ZONE: Record<When, { label: string; hi: string }> = {
  past: { label: 'Before now', hi: 'पहले, हो चुका' },
  habit: { label: 'Again and again', hi: 'बार बार, हमेशा' },
  now: { label: 'Right now', hi: 'अभी चल रहा' },
  plan: { label: 'Planned already', hi: 'पहले से plan' },
  future: { label: 'Later', hi: 'बाद में, अभी तय' },
}
const ZONES: When[] = ['past', 'habit', 'now', 'plan', 'future']

/** The time line drawing: a line with NOW in the middle; each kind of time has its own mark. */
function Line({ when }: { when: When | null }) {
  const x = { past: 18, now: 50, future: 82 }
  return (
    <svg viewBox="0 0 100 30" className="h-24 w-full" aria-hidden>
      <line x1="4" y1="18" x2="96" y2="18" stroke="#363C6B" strokeWidth="1" />
      <line x1="50" y1="10" x2="50" y2="26" stroke="#7D83B3" strokeWidth="0.6" strokeDasharray="1.5 1.5" />
      <text x="50" y="6" textAnchor="middle" fontSize="4" fill="#A9AED8" fontWeight="700">NOW</text>
      <text x="8" y="28" fontSize="3.4" fill="#59608F">before</text>
      <text x="92" y="28" textAnchor="end" fontSize="3.4" fill="#59608F">later</text>
      <AnimatePresence>
        {when === 'habit' && [10, 22, 34, 46, 58, 70, 82, 94].map((cx, i) => (
          <motion.circle key={`h${cx}`} cx={cx} cy="18" r="2" fill="#C6E85A" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.06 }} />
        ))}
        {when === 'now' && (
          <motion.rect key="now" x="44" y="15.5" width="12" height="5" rx="2.5" fill="#2ED3E6"
            initial={{ opacity: 0, scaleX: 0 }} animate={{ opacity: [0.6, 1, 0.6], scaleX: 1 }} transition={{ opacity: { repeat: Infinity, duration: 1.4 } }} />
        )}
        {(when === 'past' || when === 'future') && (
          <motion.circle key={when} cx={x[when]} cy="18" r="3" fill={when === 'past' ? '#FF70C0' : '#2ED3E6'} initial={{ scale: 0 }} animate={{ scale: 1 }} />
        )}
        {when === 'plan' && (
          <motion.g key="plan" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <motion.line x1="30" y1="18" x2="80" y2="18" stroke="#C6E85A" strokeWidth="1.4" strokeDasharray="3 2" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7 }} />
            <circle cx="30" cy="18" r="1.6" fill="#C6E85A" />
            <circle cx="82" cy="18" r="3" fill="#C6E85A" />
            <text x="30" y="12" textAnchor="middle" fontSize="3.2" fill="#C6E85A">plan made</text>
          </motion.g>
        )}
      </AnimatePresence>
    </svg>
  )
}

/** 1.6 and 1.7: read a sentence, tap when it happens. Right: the mark appears and the Hindi plays.
 *  Wrong: the zone shakes and the right one is shown; nothing is graded. */
export function TimelineView({ b, tags }: { b: TimelineBlock; tags: T }) {
  const voice = useVoice()
  const zones = ZONES.filter(z => b.items.some(it => it.when === z))
  const [k, setK] = useState(0)
  const [picked, setPicked] = useState<When | null>(null)
  const it = b.items[k]
  const done = picked !== null
  const pick = (z: When) => {
    if (done) return
    setPicked(z)
    sfx(z === it.when ? 'correct' : 'wrong', 0.35)
    voice.play(it.hi.audio, { auto: true })
  }
  const next = () => { setPicked(null); setK((k + 1) % b.items.length) }
  return (
    <Panel className="flex flex-col gap-5 p-7">
      <Head title={b.title} hi={b.hi} />
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-deep p-5">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold tracking-[0.1em] text-faint tabular-nums">{k + 1} / {b.items.length}</span>
          <Sentence s={it.s} tags={tags} show={done ? 'xray' : 'none'} size="lg" />
        </div>
        <Line when={done ? it.when : null} />
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${zones.length}, minmax(0, 1fr))` }}>
        {zones.map(z => {
          const state = !done ? '' : z === it.when ? 'border-ok bg-ok-bg' : z === picked ? 'border-bad bg-bad-bg' : 'opacity-45'
          return (
            <motion.button key={z} type="button" disabled={done} onClick={() => pick(z)} whileTap={{ scale: 0.97 }}
              animate={done && z === picked && z !== it.when ? { x: [0, -6, 6, -4, 4, 0] } : {}}
              className={`flex min-h-16 flex-col items-center justify-center rounded-2xl border-2 border-line bg-panel px-2 py-2 text-center transition hover:border-line-2 disabled:cursor-default ${state}`}>
              <span className="font-display text-base font-bold">{ZONE[z].label}</span>
              <span lang="hi" className="font-hindi text-[13px] text-muted">{ZONE[z].hi}</span>
            </motion.button>
          )
        })}
      </div>
      {done && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <p lang="hi" className="m-0 flex-1 font-hindi text-[17px] leading-relaxed text-ink-2">{it.hi.text}</p>
            <Say hi={it.hi} size="sm" />
          </div>
          <div><Button kind="soft" onClick={next}>{k + 1 < b.items.length ? 'Next sentence' : 'Start again'}<Icon name="arrow" size={16} /></Button></div>
        </motion.div>
      )}
    </Panel>
  )
}

/** 1.7: tap a card to flip the word to its next form (go → went → didn't go). */
export function MorphView({ b }: { b: MorphBlock }) {
  const [at, setAt] = useState<number[]>(() => b.items.map(() => 0))
  const flip = (i: number) => setAt(a => a.map((v, j) => (j === i ? (v + 1) % b.labels.length : v)))
  return (
    <Panel className="flex flex-col gap-5 p-7">
      <Head title={b.title} hi={b.hi} />
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
        {b.items.map((c, i) => (
          <button key={i} type="button" onClick={() => flip(i)} aria-label={`${c.steps[at[i]]}: tap for the next form`}
            className="flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-line-2 bg-raised p-3 shadow-[0_5px_0_rgba(0,0,0,0.25)] [perspective:600px]">
            <span className="text-[11px] font-bold tracking-[0.1em] text-faint">{b.labels[at[i]].toUpperCase()}</span>
            <AnimatePresence mode="wait">
              <motion.span key={at[i]} initial={{ rotateX: -90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} exit={{ rotateX: 90, opacity: 0 }}
                transition={{ duration: 0.18 }} className={`font-display text-2xl font-bold ${at[i] ? 'text-gold' : 'text-ink'}`}>{c.steps[at[i]]}</motion.span>
            </AnimatePresence>
            <span className="flex gap-1">{b.labels.map((_, j) => <span key={j} className={`h-1.5 w-1.5 rounded-full ${j === at[i] ? 'bg-gold' : 'bg-line-2'}`} />)}</span>
          </button>
        ))}
      </div>
      <span lang="hi" className="font-hindi text-[16px] text-muted">हर card पर tap कीजिए और देखिए, शब्द का रूप कैसे बदलता है।</span>
    </Panel>
  )
}

/** Word chips keyed by the word itself (lower case), so a word that stays slides to its new place
 *  and a new word (does, not) pops in. */
function Chips({ s, tags }: { s: Sent; tags: T }) {
  const seen: Record<string, number> = {}
  return (
    <>{s.tokens.map(t => {
      const w = t.t.toLowerCase()
      seen[w] = (seen[w] ?? 0) + 1
      const c = t.tag ? tags[t.tag]?.colour : undefined
      return (
        <motion.span key={`${w}#${seen[w]}`} layout initial={{ opacity: 0, scale: 0.6, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.6 }} transition={{ type: 'spring', stiffness: 380, damping: 28 }}
          className={t.punct ? 'font-display text-2xl font-bold text-ink-2' : 'rounded-2xl border-2 px-3 py-1.5 font-display text-2xl font-bold'}
          style={t.punct ? undefined : c ? { borderColor: c, color: c, background: `${c}24` } : { borderColor: '#363C6B', color: '#A9AED8' }}>{t.t}</motion.span>
      )
    })}</>
  )
}

/** 1.8: one sentence as a statement, a question and a negative. Watch the helper jump to the front. */
export function FlipView({ b, tags }: { b: FlipBlock; tags: T }) {
  const voice = useVoice()
  const [k, setK] = useState(0)
  const [mode, setMode] = useState<'statement' | 'question' | 'negative'>('statement')
  const it = b.items[k]
  const go = (m: typeof mode) => { setMode(m); if (m !== 'statement') voice.play(it.hi.audio, { auto: true }) }
  const used = [...new Set([it.statement, it.question, it.negative].flatMap(s => s.tokens.map(t => t.tag)).filter((t): t is string => !!t))]
  return (
    <Panel className="flex flex-col gap-5 p-7">
      <Head title={b.title} hi={b.hi} />
      <div className="flex min-h-24 flex-wrap items-center gap-2 rounded-2xl border border-line bg-deep p-5">
        <AnimatePresence mode="popLayout"><Chips key={k} s={it[mode]} tags={tags} /></AnimatePresence>
      </div>
      <div className="flex flex-wrap gap-1.5">{used.map(c => <TagChip key={c} tag={tags[c]} />)}</div>
      <div role="radiogroup" aria-label="Make it" className="flex flex-wrap gap-2">
        {([['statement', 'Telling'], ['question', 'Question'], ['negative', 'Saying no']] as const).map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => go(m)} className={pill(mode === m)}>{label}</button>
        ))}
        {b.items.length > 1 && (
          <Button kind="ghost" className="ml-auto" onClick={() => { setK((k + 1) % b.items.length); setMode('statement') }}>
            Next sentence<Icon name="arrow" size={16} />
          </Button>
        )}
      </div>
      {mode !== 'statement' && (
        <div className="flex items-start gap-3">
          <p lang="hi" className="m-0 flex-1 font-hindi text-[17px] leading-relaxed text-ink-2">{it.hi.text}</p>
          <Say hi={it.hi} size="sm" />
        </div>
      )}
    </Panel>
  )
}

const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six']

/** 1.9: + adds one more. A countable noun turns plural (two pencils); an uncountable one never does:
 *  you count the glasses, not the milk. */
export function CounterView({ b, tags }: { b: CounterBlock; tags: T }) {
  const voice = useVoice()
  const [n, setN] = useState<number[]>(() => b.items.map(() => 1))
  const [heard, setHeard] = useState<Set<number>>(new Set())
  const add = (i: number, d: number) => {
    setN(a => a.map((v, j) => (j === i ? Math.max(1, Math.min(6, v + d)) : v)))
    if (!heard.has(i)) { setHeard(new Set(heard).add(i)); voice.play(b.items[i].hi.audio, { auto: true }) }
  }
  const say = (it: CounterBlock['items'][number], k: number) => {
    if (it.tag === 'cn') return k === 1 ? `${/^[aeiou]/i.test(it.word) ? 'an' : 'a'} ${it.word}` : `${NUM[k]} ${it.plural}`
    return k === 1 ? `some ${it.word}` : `${NUM[k]} ${it.measures} of ${it.word}`
  }
  return (
    <Panel className="flex flex-col gap-5 p-7">
      <Head title={b.title} hi={b.hi} />
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        {b.items.map((it, i) => {
          const tag = tags[it.tag]
          return (
            <div key={i} className="flex flex-col gap-3 rounded-2xl border-2 p-4" style={{ borderColor: `${tag?.colour}66`, background: `${tag?.colour}10` }}>
              <TagChip tag={tag} />
              <div className="flex items-center gap-3">
                <button type="button" aria-label="one less" onClick={() => add(i, -1)} disabled={n[i] === 1}
                  className="grid h-11 w-11 place-items-center rounded-xl border-2 border-line-2 bg-raised disabled:opacity-40"><Icon name="minus" size={18} /></button>
                <AnimatePresence mode="popLayout">
                  <motion.span key={n[i]} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
                    className="flex-1 text-center font-display text-2xl font-bold" style={{ color: tag?.colour }}>{say(it, n[i])}</motion.span>
                </AnimatePresence>
                <button type="button" aria-label="one more" onClick={() => add(i, 1)} disabled={n[i] === 6}
                  className="grid h-11 w-11 place-items-center rounded-xl border-2 border-line-2 bg-raised text-xl font-bold disabled:opacity-40">+</button>
              </div>
              {it.tag === 'un' && n[i] > 1 && (
                <span className="text-center text-sm text-faint"><span className="line-through decoration-bad decoration-2">{NUM[n[i]]} {it.word}s</span></span>
              )}
            </div>
          )
        })}
      </div>
      <span lang="hi" className="font-hindi text-[16px] text-muted">+ दबाकर एक और जोड़िए। देखिए, किस शब्द पर s लगता है, और किस पर कभी नहीं।</span>
    </Panel>
  )
}
