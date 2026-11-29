import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { api } from '../kit/api'
import { useTags } from '../kit/data'
import { useAsync } from '../kit/hooks'
import { Icon } from '../kit/icons'
import { useGuide } from '../kit/narration'
import { stopVoice, useVoice } from '../kit/voice'
import { Sentence } from '../kit/Sentence'
import { sfx } from '../kit/sound'
import { Button, ButtonLink, ErrorNote, Loading, Panel, Say, TagChip } from '../kit/ui'
import type { Example, Round, Tag, UnitPayload } from '../kit/types'
import { Runner } from '../play/Runner'
import { LearnFlow, RulesPage } from '../blocks/Teach'
import { ExamView } from '../play/Exam'
import { ChatDock } from '../kit/ChatDock'
import { useTimeTracker } from '../kit/time'
import { STEPS, stepFor } from '../kit/steps'
import { useScreenText } from '../kit/chatFocus'
import { PageGuide } from '../kit/Guide'
import { AudioLoad } from '../kit/AudioLoad'

type Step = (typeof STEPS)[number]['id']

function visited(unit: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(`gq-steps-${unit}`) || '[]')) } catch { return new Set() }
}

export default function UnitPage() {
  const id = useParams().id ?? '1.1'
  const [sp, setSp] = useSearchParams()
  const step = (stepFor(sp.get('step')) as Step) || 'learn'
  const [ex, setEx] = useState({ unit: id, page: 0 })   // Examples: which batch of 8 (starts at 0 in each unit)
  const exPage = ex.unit === id ? ex.page : 0
  const setExPage = (page: number) => setEx({ unit: id, page })
  const [exMore, setExMore] = useState(false)
  const { data: u, error, reload } = useAsync(() => api.unit(id), [id])
  const tags = useTags()
  const [seen, setSeen] = useState(() => visited(id))
  useGuide(step === 'learn' || step === 'practise' ? null : step)   // Learn speaks its own intro
  useTimeTracker(u?.status.unlocked ? id : null, step)

  useEffect(() => {
    const s = visited(id)
    s.add(step)
    try { localStorage.setItem(`gq-steps-${id}`, JSON.stringify([...s])) } catch { /* ignore */ }
    setSeen(s)
  }, [id, step])

  if (error) return <ErrorNote msg={error} />
  if (!u) return <Loading />
  if (!u.status.unlocked) return (
    <Panel className="mx-auto flex max-w-xl flex-col items-center gap-4 p-10 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-[#1B1F40] text-faint"><Icon name="lock" size={30} /></span>
      <h1 className="m-0 font-display text-3xl font-bold">Unit {u.id} is locked</h1>
      <p className="m-0 text-muted">Pass the exam of the unit before it to open “{u.title}”.</p>
      <ButtonLink to="/">Back to today</ButtonLink>
    </Panel>
  )
  const idx = STEPS.findIndex(s => s.id === step)
  const go = (s: Step) => { setSp({ step: s }); sfx('step', 0.25); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      {/* A quiet one-line header: the lesson below is what matters, so this stays small. */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Link to="/" title="Back to today" aria-label="Back to today"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted no-underline hover:bg-raised hover:text-ink"><Icon name="back" size={18} /></Link>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">Unit {u.id}</div>
          <h1 className="m-0 truncate font-display text-base font-semibold text-ink-2">{u.title}</h1>
        </div>
        <AudioLoad key={u.id} unit={u.id} />
        <nav aria-label="Unit parts" className="flex max-w-full overflow-x-auto rounded-xl border border-line bg-section p-1">
          {STEPS.map(s => {
            const active = s.id === step, done = seen.has(s.id) && !active
            return (
              <button key={s.id} type="button" onClick={() => go(s.id)} aria-current={active ? 'step' : undefined} title={s.purpose}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${active ? 'bg-raised text-gold' : 'text-muted hover:text-ink'}`}>
                {done && <Icon name="check" size={13} width={3} className="text-ok" />}{s.label}
              </button>
            )
          })}
        </nav>
      </header>

      <motion.div key={step} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-5">
        {step === 'learn' && <LearnFlow unit={u} tags={tags} onOpen={st => go(st as Step)} />}
        {step === 'rules' && <RulesPage unit={u} tags={tags} />}
        {step === 'notice' && <Notice unit={u} tags={tags} page={exPage} onMore={setExMore} />}
        {step === 'practise' && <Practise unit={u} onDone={reload} />}
        {step === 'exam' && <ExamView unit={u} onDone={reload} />}
      </motion.div>

      <ChatDock unit={u.id} step={step} title={u.title} />
      {step !== 'practise' && step !== 'learn' && (
        <div className="flex justify-between gap-3">
          {idx > 0 ? <Button kind="ghost" onClick={() => go(STEPS[idx - 1].id)}><Icon name="back" size={18} />{STEPS[idx - 1].label}</Button> : <span />}
          <div className="flex flex-wrap justify-end gap-3">
            {step === 'notice' && exPage > 0 && <Button kind="ghost" onClick={() => { setExPage(exPage - 1); window.scrollTo({ top: 0, behavior: 'smooth' }) }}><Icon name="back" size={18} />Previous 8</Button>}
            {step === 'notice' && exMore && <Button kind="soft" onClick={() => { setExPage(exPage + 1); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>8 more examples</Button>}
            {idx < STEPS.length - 1 && <Button onClick={() => go(STEPS[idx + 1].id)}>Next: {STEPS[idx + 1].label}<Icon name="arrow" size={18} /></Button>}
          {idx === STEPS.length - 1 && <ButtonLink to="/">Back to today<Icon name="arrow" size={18} /></ButtonLink>}
          </div>
        </div>
      )}
    </div>
  )
}

function Notice({ unit, tags, page, onMore }: { unit: UnitPayload; tags: Record<string, Tag>; page: number; onMore: (more: boolean) => void }) {
  const [xray, setXray] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const voice = useVoice()
  const { data } = useAsync(() => api.examples(unit.id, page), [unit.id, page])
  useEffect(() => { onMore(!!data?.more) }, [data, onMore])   // the "8 more examples" button sits next to Next
  // opening a sentence plays its Hindi explanation straight away; the speaker replays it
  const toggle = (e: Example) => {
    if (open === e.id) { setOpen(null); stopVoice(); return }
    setOpen(e.id)
    if (e.hi.audio) voice.play(e.hi.audio)
  }
  // the colour key for what is on screen: this unit's word jobs, or every job used in these sentences
  const shown = xray && data
    ? [...new Set(data.items.flatMap(e => e.s.tokens.map(t => t.tag).filter((t): t is string => !!t)))]
    : unit.compare
  useScreenText('examples', data && `Examples on screen${xray ? ' (X-ray on: every word labelled with its job)' : ''}:\n` +
    data.items.map(e => `- ${e.s.text}  [${e.s.tokens.filter(t => t.tag).map(t => `${t.t}=${t.tag}`).join(', ')}]  Note: ${e.note}`).join('\n'))
  return (
    <div className="flex flex-col gap-4">
      <PageGuide step="notice" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span className="text-faint">Colour</span>
        <div role="radiogroup" aria-label="Which words get colour" className="inline-flex rounded-xl border border-line bg-section p-1">
          {[{ on: false, label: 'This unit’s words' }, { on: true, label: 'Every word’s job' }].map(o => (
            <button key={o.label} type="button" role="radio" aria-checked={xray === o.on} onClick={() => setXray(o.on)}
              className={`rounded-lg px-3 py-1 font-semibold transition ${xray === o.on ? 'bg-raised text-gold' : 'text-muted hover:text-ink'}`}>{o.label}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">{shown.map(c => <TagChip key={c} tag={tags[c]} />)}</div>
        {data && <span className="ml-auto text-faint tabular-nums">{page * 8 + 1}–{page * 8 + data.items.length} of {data.total}</span>}
      </div>
      {!data ? <Loading /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.items.map((e: Example, i) => (
            <motion.div key={e.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <Panel className="flex flex-col gap-2 p-5">
                <div className="flex items-start gap-3">
                  <button className="min-w-0 flex-1 text-left" onClick={() => toggle(e)} aria-expanded={open === e.id}>
                    <Sentence s={e.s} tags={tags} show={xray ? 'xray' : unit.compare} labels={xray} />
                  </button>
                </div>
                {open === e.id && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-start gap-2 border-t border-line pt-3">
                    <p lang="hi" className="m-0 flex-1 font-hindi text-[17px] leading-relaxed text-ink-2">{e.hi.text}</p>
                    <Say hi={e.hi} size="sm" />
                  </motion.div>
                )}
              </Panel>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}

function Practise({ unit, onDone }: { unit: UnitPayload; onDone: () => void }) {
  const [round, setRound] = useState<Round | null>(null)
  const [busy, setBusy] = useState(false)
  useGuide('practise')
  const start = async () => {
    setBusy(true)
    try { setRound(await api.round(unit.id)) } finally { setBusy(false) }
  }
  if (round) return <Runner key={round.items.map(q => q.gid).join()} round={round} onExit={() => { setRound(null); onDone() }} onAgain={start} />
  return (
    <div className="flex flex-col gap-6">
      <Panel className="flex flex-col items-start gap-4 p-7">
        <PageGuide step="practise" />
        <div>
          <h2 className="m-0 font-display text-2xl font-semibold">Practice rounds of 10</h2>
          <p className="m-0 mt-1 max-w-2xl text-[16px] text-muted">Mixed questions from this unit and the ones before. Practice gets you ready; passing the unit is the exam.</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={start} disabled={busy}><Icon name="play" fill="currentColor" stroke="none" size={16} />{busy ? 'Getting questions…' : 'Start a round'}</Button>
          <span className="text-sm text-muted">{unit.status.seen} of {unit.status.total} met so far</span>
        </div>
      </Panel>
    </div>
  )
}
