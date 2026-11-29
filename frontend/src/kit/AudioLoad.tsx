import { useEffect, useState } from 'react'
import { api, type AudioStatus } from './api'
import { Icon } from './icons'
import { useSettings } from './settings'

/**
 * "Load audio" for one unit: makes every Hindi clip of the unit on the server ahead of time, so no
 * speaker has to wait for its clip while the learner studies. Hidden once every clip is ready.
 */
export function AudioLoad({ unit }: { unit: string }) {
  const [st, setSt] = useState<AudioStatus | null>(null)
  const s = useSettings()

  useEffect(() => {
    let alive = true
    api.audioStatus(unit).then(x => { if (alive) setSt(x) }, () => {})
    return () => { alive = false }
  }, [unit])

  useEffect(() => {                       // while the server is making clips, follow its progress
    if (!st?.running) return
    const t = setTimeout(() => { api.audioStatus(unit).then(setSt, () => {}) }, 2000)
    return () => clearTimeout(t)
  }, [st, unit])

  if (!s.voice || !st || (st.ready >= st.total && !st.running)) return null
  const load = () => { api.loadAudio(unit).then(setSt, () => {}) }
  const pct = Math.round((st.ready / Math.max(1, st.total)) * 100)

  if (st.running) return (
    <span role="status" title="Making this unit's audio" className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-line bg-section px-3 py-1.5 text-sm text-muted">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      <span className="tabular-nums">Audio {pct}%</span>
    </span>
  )
  const title = `इस unit की सारी आवाज़ अभी बना लीजिए, फिर सुनने के लिए रुकना नहीं पड़ेगा। (${st.ready} of ${st.total} ready)`
  return (
    <button type="button" onClick={load} title={title}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-section px-3 py-1.5 text-sm font-semibold text-muted transition hover:text-ink disabled:opacity-60">
      <Icon name="download" size={15} />
      {st.failed ? 'Retry audio' : 'Load audio'}
    </button>
  )
}
