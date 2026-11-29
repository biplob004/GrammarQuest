import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Icon } from './icons'
import { Speaker } from './Speaker'
import type { Hi, Tag } from './types'

const KIND = {
  gold: 'bg-gold text-gold-ink shadow-[inset_0_-4px_0_var(--color-gold-edge),0_10px_24px_rgba(255,201,60,0.18)] hover:brightness-105',
  soft: 'bg-raised text-ink border border-line-2 hover:bg-[#252b58]',
  ghost: 'text-ink-2 hover:bg-raised',
  danger: 'border border-bad/60 text-[#FFD7D7] hover:bg-bad/10',
} as const

type BtnProps = { kind?: keyof typeof KIND; size?: 'md' | 'lg'; className?: string; children: ReactNode }
const base = (kind: keyof typeof KIND, size: 'md' | 'lg', className = '') =>
  `inline-flex items-center justify-center gap-2 rounded-2xl font-display font-bold transition active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 ${size === 'lg' ? 'min-h-14 px-7 text-lg' : 'min-h-12 px-5 text-base'} ${KIND[kind]} ${className}`

export function Button({ kind = 'gold', size = 'md', className, children, ...rest }: BtnProps & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={base(kind, size, className)} {...rest}>{children}</button>
}

export function ButtonLink({ to, kind = 'gold', size = 'md', className, children }: BtnProps & { to: string }) {
  return <Link to={to} className={base(kind, size, className)}>{children}</Link>
}

export function Panel({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, string>) {
  return <div className={`rounded-[1.75rem] border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] ${className}`} {...rest}>{children}</div>
}

export function Eyebrow({ children, className = '', colour }: { children: ReactNode; className?: string; colour?: string }) {
  return <div className={`font-display text-[13px] font-semibold uppercase tracking-[0.1em] text-faint ${className}`} style={colour ? { color: colour } : undefined}>{children}</div>
}

export function Bar({ value, colour = '#5B8CFF', className = '' }: { value: number; colour?: string; className?: string }) {
  return (
    <div className={`h-2.5 overflow-hidden rounded-full bg-[#262B52] ${className}`}>
      <motion.div className="h-full rounded-full" style={{ background: colour }} initial={false}
        animate={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  )
}

/** One segment per question in a round: green right, red wrong, gold outline = current. */
export function Segments({ states }: { states: ('right' | 'wrong' | 'now' | 'todo')[] }) {
  return (
    <div className="flex flex-1 gap-1.5" role="img" aria-label={`Question ${states.indexOf('now') + 1} of ${states.length}`}>
      {states.map((s, i) => (
        <span key={i} className={`h-2.5 flex-1 rounded-full ${s === 'right' ? 'bg-ok' : s === 'wrong' ? 'bg-bad' : 'bg-[#262B52]'} ${s === 'now' ? 'ring-2 ring-gold' : ''}`} />
      ))}
    </div>
  )
}

/** Coloured square with the tag's icon. */
export function TagTile({ tag, size = 44, dim = false }: { tag?: Tag; size?: number; dim?: boolean }) {
  return (
    <span className="grid shrink-0 place-items-center" style={{
      width: size, height: size, borderRadius: size * 0.32,
      background: dim ? '#1B1F40' : tag?.colour ?? '#1B1F40', color: dim ? '#59608F' : '#0B0D1F',
    }}>
      <Icon name={tag?.icon ?? 'dot'} size={size * 0.5} width={2.2} />
    </span>
  )
}

export function TagChip({ tag }: { tag?: Tag }) {
  if (!tag) return null
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold tracking-wide"
      style={{ background: `${tag.colour}26`, color: tag.colour }}>
      <Icon name={tag.icon} size={13} width={2.4} />{tag.name}
    </span>
  )
}

/** Speaker for a Hindi line (shows the text too when subtitles are on). */
export function Say({ hi, size }: { hi?: Hi | null; size?: 'sm' | 'md' }) {
  if (!hi?.audio) return null
  return <Speaker src={hi.audio} text={hi.text} lang="hi" size={size} />
}

/** Tiny formatter for rule cards: lines starting with "- " become a list; **bold** and *italic*. */
export function RichText({ text }: { text: string }) {
  const inline = (s: string) => s.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((p, i) =>
    p.startsWith('**') ? <strong key={i} className="font-semibold text-ink">{p.slice(2, -2)}</strong>
      : p.startsWith('*') ? <em key={i} className="text-ink-2">{p.slice(1, -1)}</em> : p)
  const lines = text.trim().split('\n')
  const items = lines.filter(l => l.startsWith('- '))
  if (items.length === lines.length) {
    return <ul className="flex list-none flex-col gap-2.5 p-0">{items.map((l, i) => (
      <li key={i} className="flex gap-3 leading-relaxed"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
        <span>{inline(l.slice(2))}</span></li>))}</ul>
  }
  return <>{lines.map((l, i) => <p key={i} className="leading-relaxed">{inline(l)}</p>)}</>
}

/** A short explanation that appears above its child on hover or keyboard focus. */
export function Tip({ tip, children, className = '' }: { tip: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div tabIndex={0} className={`group relative outline-none focus-visible:ring-2 focus-visible:ring-gold ${className}`}>
      {children}
      <span role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-60 -translate-x-1/2 rounded-lg border border-line bg-raised px-3 py-2 text-xs leading-snug text-ink-2 opacity-0 shadow-xl transition group-hover:opacity-100 group-focus:opacity-100">
        {tip}
      </span>
    </div>
  )
}

export function Loading() {
  return <div className="grid min-h-[40vh] place-items-center text-muted">Loading…</div>
}

export function ErrorNote({ msg }: { msg: string }) {
  return <Panel className="p-6 text-[#FFD7D7]">Something went wrong: {msg}</Panel>
}
