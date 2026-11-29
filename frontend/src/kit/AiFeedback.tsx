import { motion } from 'framer-motion'
import { Icon } from './icons'
import type { Feedback } from './types'

/** The AI's structured check of a typed answer: exact mistakes, explained in Hindi (English only as a fallback). */
export function AiFeedback({ fb }: { fb: Feedback }) {
  const good = fb.correct && fb.mistakes.length === 0
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={`flex flex-col gap-3 rounded-2xl border p-4 ${good ? 'border-ok/50 bg-ok-bg' : 'border-[#5A4E1C] bg-[#211D0E]'}`}>
      <div className="flex items-center gap-2 font-display font-bold">
        <Icon name="sparkles" size={18} className="text-gold" />{good ? 'The AI says this is correct' : 'The AI found these'}
        <span className="ml-auto rounded-full bg-black/25 px-2.5 py-0.5 text-sm tabular-nums">{fb.score}/100</span>
      </div>
      {fb.task_note && (
        <div className="rounded-xl border border-bad/40 bg-black/20 p-3 text-[15px]">
          <div className="font-semibold text-[#FFC9C9]">What the task asked</div>
          {fb.task_note_hi ? <div lang="hi" className="mt-1 font-hindi text-ink-2">{fb.task_note_hi}</div> : <div className="mt-1 text-ink-2">{fb.task_note}</div>}
        </div>
      )}
      {fb.mistakes.map((m, i) => (
        <div key={i} className="rounded-xl bg-black/20 p-3 text-[15px]">
          <span className="text-[#FF9A9A] line-through decoration-2">{m.wrong}</span>
          <span className="mx-2 text-faint">→</span>
          <span className="font-semibold text-[#9EF0C8]">{m.fix}</span>
          {m.why_hi ? <div lang="hi" className="mt-1 font-hindi text-ink-2">{m.why_hi}</div> : <div className="mt-1 text-ink-2">{m.why}</div>}
        </div>
      ))}
      {fb.improved_version && !good && <div className="text-[15px]"><span className="font-semibold">Corrected: </span>{fb.improved_version}</div>}
      {fb.tip_hi ? <div lang="hi" className="font-hindi text-[15px] text-ink-2">{fb.tip_hi}</div> : fb.tip && <div className="text-[15px] text-ink-2">{fb.tip}</div>}
    </motion.div>
  )
}
