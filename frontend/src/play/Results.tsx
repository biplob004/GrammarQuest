import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { api } from '../kit/api'
import { useTags } from '../kit/data'
import { StatusTag, confetti } from '../kit/fx'
import { useAsync } from '../kit/hooks'
import { Icon } from '../kit/icons'
import { celebrationClip } from '../kit/narration'
import { sfx } from '../kit/sound'
import { Bar, Button, Eyebrow, Panel, Say, TagChip } from '../kit/ui'
import { useVoice } from '../kit/voice'
import type { Question, Round, RoundRes } from '../kit/types'
import { questionTag } from '../questions'

/** The question in one line of text (for lists of mistakes and gems). */
export function questionText(q: Question): string {
  switch (q.type) {
    case 'job': case 'highlight': case 'swap': return q.s.text
    case 'pair': return `${q.a.text} / ${q.b.text}`
    case 'gap': return q.s.replace('___', '…')
    case 'fix': return q.wrong
    case 'transform': return q.source
    case 'sort': return q.words.map(w => w.t).join(', ')
    case 'order': return q.tiles.map(t => t.t).join(' · ')
  }
}

export function Results({ round, first, result, best, onRetry, onAgain, onExit, heading = 'Round complete' }: {
  round: Round; first: Record<string, boolean>; result: RoundRes; best: number
  onRetry: () => void; onAgain?: () => void; onExit: () => void; heading?: string
}) {
  const tags = useTags()
  const voice = useVoice()
  const { data: course } = useAsync(() => api.course(), [])
  const items = round.items
  const right = items.filter(q => first[q.gid]).length
  const ratio = items.length ? right / items.length : 0
  const unit = round.unit ? result.units[round.unit] : undefined
  const wrong = items.filter(q => first[q.gid] === false)
  const title = (id: string) => course?.levels.flatMap(l => l.units).find(u => u.id === id)?.title ?? `Unit ${id}`

  useEffect(() => {
    if (ratio >= 0.7) { sfx('win', 0.6); confetti() } else sfx(ratio >= 0.5 ? 'star' : 'lose', 0.5)
    if (result.unlocked.length) setTimeout(() => sfx('unlock', 0.6), 1400)
    return voice.later(celebrationClip(ratio), 900, { auto: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const byTag: Record<string, [number, number]> = {}
  for (const q of items) {
    const t = questionTag(q)
    if (!t) continue
    byTag[t] ??= [0, 0]
    byTag[t][0] += first[q.gid] ? 1 : 0
    byTag[t][1] += 1
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', bounce: 0.35 }}>
        <Panel className="flex flex-col items-center gap-3 p-8 text-center">
          <Eyebrow>{round.kind === 'exam' ? `Unit ${round.unit} · exam` : round.kind === 'boss' ? `Unit ${round.unit} · boss round` : round.kind === 'practice' ? `Unit ${round.unit} · practice` : round.kind === 'review' ? 'Daily review' : 'Mistakes'}</Eyebrow>
          <h1 className="m-0 font-display text-4xl font-extrabold">{heading}</h1>
          {unit && unit.after > unit.before && (
            <div className="flex flex-col items-center gap-1">
              <StatusTag status={unit.after} size="md" />
              <div className="font-display text-xl font-bold">{unit.after >= 2 ? `Unit ${round.unit} mastered` : `Unit ${round.unit} passed`}</div>
            </div>
          )}
          {unit && round.kind === 'exam' && unit.after === unit.before && (
            <p className="m-0 text-muted">{unit.after === 0
              ? `${right} of ${items.length}. Passing needs ${Math.ceil(items.length * 0.8)}. Practise today, and take the exam again tomorrow.`
              : unit.after === 1 ? `Mastering needs ${Math.ceil(items.length * 0.9)} of ${items.length}, 3 or more days after you passed.` : 'Already mastered. Nice to see it stick.'}</p>
          )}
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Stat value={`${right} / ${items.length}`} label="correct" />
            <Stat value={String(best)} label="best combo" streak />
          </div>
        </Panel>
      </motion.div>

      {Object.keys(byTag).length > 0 && (
        <Panel className="flex flex-col gap-3 p-6">
          <h2 className="m-0 font-display text-xl font-bold">By job</h2>
          <div className="grid items-center gap-x-4 gap-y-3" style={{ gridTemplateColumns: 'auto minmax(0,1fr) auto' }}>
            {Object.entries(byTag).map(([t, [r, n]]) => (
              <div key={t} className="contents">
                <TagChip tag={tags[t]} />
                <Bar value={r / n} colour={tags[t]?.colour} />
                <span className="text-sm text-ink-2">{r}/{n}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {wrong.length > 0 && (
        <Panel className="flex flex-col gap-3 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 font-display text-xl font-bold">Added to your review deck</h2>
            <span className="ml-auto inline-flex items-center gap-1.5 text-sm text-muted"><Icon name="clock" size={15} />Comes back tomorrow</span>
          </div>
          {wrong.map(q => (
            <div key={q.gid} className="flex items-center gap-3 rounded-2xl border border-section bg-section p-4">
              <div className="min-w-0 flex-1">
                <div className="text-[17px]">{questionText(q)}</div>
                <div lang="hi" className="font-hindi text-[15px] text-muted">{q.hi.text}</div>
              </div>
              <Say hi={q.hi} size="sm" />
            </div>
          ))}
        </Panel>
      )}

      {result.unlocked.map(u => (
        <motion.div key={u} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }}
          className="flex items-center gap-4 rounded-3xl border border-gold bg-section p-5 shadow-[0_0_0_4px_rgba(255,201,60,0.1)]">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gold text-gold-ink"><Icon name="sparkles" size={22} /></span>
          <div>
            <Eyebrow colour="#FFC93C">Unlocked</Eyebrow>
            <div className="font-display text-xl font-bold">Unit {u} · {title(u)}</div>
          </div>
        </motion.div>
      ))}

      <div className="flex flex-wrap justify-end gap-3">
        {wrong.length > 0 && <Button kind="soft" onClick={onRetry}><Icon name="retry" size={18} />Practise the {wrong.length} mistake{wrong.length > 1 ? 's' : ''}</Button>}
        {onAgain && <Button kind="soft" onClick={onAgain}>Another round</Button>}
        <Button onClick={onExit}>Continue <Icon name="arrow" size={18} /></Button>
      </div>
    </div>
  )
}

function Stat({ value, label, gold, streak }: { value: string; label: string; gold?: boolean; streak?: boolean }) {
  return (
    <span className={`flex min-w-28 flex-col rounded-2xl border px-4 py-3 ${gold ? 'border-[#5A4E1C] bg-[#2E2A12]' : streak ? 'border-[#5A3A22] bg-[#2B1E1A]' : 'border-section bg-section'}`}>
      <span className={`font-display text-2xl font-extrabold ${gold ? 'text-gold' : streak ? 'text-streak' : ''}`}>{value}</span>
      <span className="text-[13px] text-muted">{label}</span>
    </span>
  )
}
