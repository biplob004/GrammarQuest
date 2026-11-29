import type { Question, Tag } from '../kit/types'
import type { Answer } from './common'
import { Gap } from './Gap'
import { Highlight } from './Highlight'
import { Job } from './Job'
import { Order } from './Order'
import { Pair } from './Pair'
import { Sort } from './Sort'
import { Swap } from './Swap'
import { TypeIt } from './TypeIt'

export type { Answer } from './common'

/** Renders any question type. Add a new type here and in backend/content.py. */
export function QuestionView({ q, tags, done, onAnswer }: { q: Question; tags: Record<string, Tag>; done: Answer | null; onAnswer: (a: Answer) => void }) {
  const p = { tags, done, onAnswer }
  switch (q.type) {
    case 'job': return <Job q={q} {...p} />
    case 'highlight': return <Highlight q={q} {...p} />
    case 'swap': return <Swap q={q} {...p} />
    case 'pair': return <Pair q={q} {...p} />
    case 'gap': return <Gap q={q} {...p} />
    case 'fix':
    case 'transform': return <TypeIt q={q} {...p} />
    case 'sort': return <Sort q={q} {...p} />
    case 'order': return <Order q={q} {...p} />
  }
}

/** What a question practises, as a tag key (for the by-job breakdown), when there is one. */
export function questionTag(q: Question): string | null {
  switch (q.type) {
    case 'job': return q.answer
    case 'highlight': return q.find
    case 'swap': return 'pro'
    case 'fix': return q.focus
    default: return null
  }
}
