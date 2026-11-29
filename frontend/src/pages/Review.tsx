import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../kit/api'
import { noteReviewDue } from '../kit/data'
import { useAsync } from '../kit/hooks'
import { Icon } from '../kit/icons'
import { useGuide } from '../kit/narration'
import { Button, ButtonLink, ErrorNote, Loading, Panel, Say } from '../kit/ui'
import { Runner } from '../play/Runner'
import { questionText } from '../play/Results'
import { useTimeTracker } from '../kit/time'

/** One place to remember: questions due today across all units, and, when nothing is due,
 *  the latest mistakes to retry. */
export default function Review() {
  const nav = useNavigate()
  const { data, error, reload } = useAsync(() => api.review().then(r => { noteReviewDue(r.due_total ?? 0); return r }), [])
  const { data: m, reload: reloadM } = useAsync(() => api.mistakes(), [])
  const [retry, setRetry] = useState(false)
  useGuide('review')
  useTimeTracker('all', 'review')
  if (error) return <ErrorNote msg={error} />
  if (!data || !m) return <Loading />
  if (data.items.length) return <Runner round={data} onExit={() => nav('/')} onAgain={reload} />
  if (retry) return <Runner round={m} onExit={() => { setRetry(false); reloadM() }} />
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <Panel className="flex flex-col items-center gap-3 p-8 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-ok-bg text-ok"><Icon name="check" size={28} width={3} /></span>
        <h1 className="m-0 font-display text-3xl font-bold">Nothing due today</h1>
        <p className="m-0 max-w-md text-muted">Questions come back here after 1 day, 3 days, a week, 3 weeks and 2 months. Missed ones come back tomorrow.</p>
        {!m.items.length && <ButtonLink to="/">Back to today</ButtonLink>}
      </Panel>
      {m.items.length > 0 && (
        <Panel className="flex flex-col gap-3 p-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="m-0 flex-1 font-display text-xl font-bold">Your latest mistakes</h2>
            <Button onClick={() => setRetry(true)}><Icon name="retry" size={18} />Retry {m.items.length}</Button>
          </div>
          {m.items.slice(0, 8).map(q => (
            <div key={q.gid} className="flex items-center gap-3 rounded-2xl bg-section p-4">
              <div className="min-w-0 flex-1"><div className="text-[17px]">{questionText(q)}</div><div lang="hi" className="font-hindi text-[15px] text-muted">{q.hi.text}</div></div>
              <Say hi={q.hi} size="sm" />
            </div>
          ))}
          {m.items.length > 8 && <p className="m-0 text-sm text-muted">and {m.items.length - 8} more in the retry round.</p>}
        </Panel>
      )}
    </div>
  )
}
