import { Bar } from './ui'
import type { Strength, Tag } from './types'

const TASK: Record<string, string> = { gap: 'Fill the gap', swap: 'Swap test', pair: 'Same word, two jobs', sort: 'Sorting', order: 'Word order', transform: 'Rewriting' }

/** How well each skill of a unit is held in memory (over the questions met so far; 'new' = none yet). It fades when questions come due, so it is
 *  an honest picture of what needs a review, not a score that only goes up. */
export function StrengthMap({ items, tags, compact = false }: { items: Strength[]; tags: Record<string, Tag>; compact?: boolean }) {
  if (!items.length) return null
  return (
    <div className="grid items-center gap-x-3 gap-y-2" style={{ gridTemplateColumns: 'auto minmax(80px,1fr) auto' }}>
      {items.map(s => {
        const tag = tags[s.key]
        return (
          <div key={s.key} className="contents">
            <span className={`truncate font-semibold ${compact ? 'text-xs' : 'text-sm'}`} style={{ color: tag?.colour ?? '#A9AED8' }}>{tag?.name ?? TASK[s.key] ?? s.key}</span>
            <Bar value={s.strength} colour={tag?.colour ?? '#5B8CFF'} className={compact ? 'h-1.5' : ''} />
            <span className="text-xs text-muted tabular-nums" title={`${s.seen} of ${s.n} questions met`}>{s.seen ? `${Math.round(s.strength * 100)}%` : 'new'}</span>
          </div>
        )
      })}
    </div>
  )
}
