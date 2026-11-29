import { Fragment } from 'react'
import type { Sent, Tag } from './types'

type Props = {
  s: Sent
  tags: Record<string, Tag>
  /** which tags get colour: none, all ("xray"), or a list */
  show?: 'none' | 'xray' | string[]
  /** small labels under each coloured word */
  labels?: boolean
  /** colour for the [target] word: undefined = neutral highlight, a tag = that tag's colour */
  targetTag?: string
  size?: 'md' | 'lg' | 'xl'
  className?: string
  lang?: string
}

const SIZE = { md: 'text-lg', lg: 'text-2xl', xl: 'text-3xl sm:text-4xl' }

export function Sentence({ s, tags, show = 'none', labels = false, targetTag, size = 'md', className = '', lang }: Props) {
  const lit = (tag?: string) => !!tag && (show === 'xray' || (Array.isArray(show) && show.includes(tag)))
  const words = s.tokens.map((t, i) => {
    const space = i > 0 && !t.punct ? ' ' : ''
    if (t.punct) return <Fragment key={i}>{t.t}</Fragment>
    const info = t.tag ? tags[t.tag] : undefined
    if (t.target) {
      const c = targetTag ? tags[targetTag]?.colour : undefined
      return (
        <Fragment key={i}>{space}
          <span className="rounded-lg px-1.5 font-bold transition-colors"
            style={c ? { color: c, background: `${c}29`, boxShadow: `inset 0 -4px 0 ${c}` } : { background: 'rgba(255,255,255,0.07)', boxShadow: 'inset 0 -4px 0 #7D83B3' }}>
            {t.t}
          </span>
        </Fragment>
      )
    }
    if (labels && lit(t.tag) && info) {
      return (
        <Fragment key={i}>{space}
          <span className="inline-flex flex-col items-center align-top leading-tight">
            <span className="font-semibold" style={{ color: info.colour }}>{t.t}</span>
            <span className="mt-0.5 text-[10px] font-bold tracking-[0.08em]" style={{ color: info.colour }}>{info.short}</span>
          </span>
        </Fragment>
      )
    }
    if (lit(t.tag) && info) {
      return (
        <Fragment key={i}>{space}
          <span title={info.name} className="rounded-md px-1 font-semibold" style={{ color: info.colour, background: `${info.colour}1f`, boxShadow: `inset 0 -2px 0 ${info.colour}` }}>{t.t}</span>
        </Fragment>
      )
    }
    return <Fragment key={i}>{space}{t.t}</Fragment>
  })
  return (
    <span className={`inline-flex items-start gap-3 ${className}`}>
      <span lang={lang} className={`${SIZE[size]} font-display font-semibold ${labels ? 'leading-[2.4]' : 'leading-[1.6]'}`}>{words}</span>
    </span>
  )
}
