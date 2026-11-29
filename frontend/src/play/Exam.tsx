/**
 * The unit exam: 50 questions covering every lesson card, no second tries. 40 right passes the unit
 * (and opens the next one); 45 right, 3 or more days after passing, masters it. One try a day:
 * starting the exam uses the day's try, so a failed exam can be taken again tomorrow.
 */
import { PageGuide } from '../kit/Guide'
import { useState } from 'react'
import { api } from '../kit/api'
import { StatusTag } from '../kit/fx'
import { Icon } from '../kit/icons'
import { Button, Panel } from '../kit/ui'
import type { Round, UnitPayload } from '../kit/types'
import { Runner } from './Runner'

export const EXAM = { size: 50, pass: 40, master: 45 }

export function ExamView({ unit, onDone }: { unit: UnitPayload; onDone: () => void }) {
  const [round, setRound] = useState<Round | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const st = unit.status
  const start = async () => {
    setBusy(true); setErr(null)
    try { setRound(await api.exam(unit.id)) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  if (round) return <Runner round={round} retries={false} heading="Exam complete" onExit={() => { setRound(null); onDone() }} />

  const goal = st.status ? `${EXAM.master} of ${EXAM.size} masters this unit (3 or more days after you passed).`
    : `${EXAM.pass} of ${EXAM.size} passes this unit and opens the next one.`
  return (
    <Panel className="mx-auto flex w-full max-w-2xl flex-col items-start gap-5 p-8">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#2B1E1A] text-streak"><Icon name="target" size={24} /></span>
        <div>
          <h2 className="m-0 font-display text-2xl font-semibold">Unit {unit.id} exam</h2>
          <StatusTag status={st.status} />
        </div>
      </div>
      <PageGuide step="exam" />
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[16px] text-ink-2">
        <li className="flex gap-2"><Icon name="check" size={16} className="mt-1 shrink-0 text-faint" />{EXAM.size} questions from the whole unit, no second tries. About 20 minutes.</li>
        <li className="flex gap-2"><Icon name="check" size={16} className="mt-1 shrink-0 text-faint" />{goal}</li>
        <li className="flex gap-2"><Icon name="check" size={16} className="mt-1 shrink-0 text-faint" />One try a day. Starting uses today’s try, even if you leave early. If you don’t pass, try again tomorrow.</li>
      </ul>
      {st.exam_today
        ? <p className="m-0 rounded-2xl bg-section px-4 py-3 text-ink-2">You’ve used today’s try. Practise today, and take the exam again tomorrow.</p>
        : <Button onClick={start} disabled={busy}>{busy ? 'Getting the questions…' : 'Start the exam'}</Button>}
      {err && <p className="m-0 text-sm text-[#FFB1B1]">{err}</p>}
    </Panel>
  )
}
