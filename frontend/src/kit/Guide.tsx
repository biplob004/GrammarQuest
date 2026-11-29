import { useEffect, useState } from 'react'
import { getUI } from './data'
import { Say } from './ui'
import type { Hi } from './types'

/** A page's instruction in Hindi (content/ui.yaml `guides`), shown as text with its speaker,
 *  so a learner always knows what to do here. It is also spoken once on the first visit (useGuide). */
export function PageGuide({ step }: { step: string }) {
  const [g, setG] = useState<Hi | null>(null)
  useEffect(() => {
    let on = true
    getUI().then(u => { if (on) setG(u.guides[step] ?? null) }).catch(() => {})
    return () => { on = false }
  }, [step])
  if (!g?.text) return null
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line bg-deep p-4">
      <Say hi={g} size="sm" />
      <p lang="hi" className="m-0 flex-1 font-hindi text-[17px] leading-relaxed text-ink-2">{g.text}</p>
    </div>
  )
}
