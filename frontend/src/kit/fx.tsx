import { useSyncExternalStore } from 'react'
import { motion } from 'framer-motion'
import { Icon } from './icons'

const COLOURS = ['#5B9BFF', '#B794FF', '#FF7A7A', '#3DDC97', '#FF9F43', '#2ED3E6', '#FF70C0', '#C6E85A', '#FFC93C']

let bursts: number[] = []
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())
const useBursts = () => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => bursts)

export function confetti() {
  const id = Date.now() + Math.random()
  bursts = [...bursts, id]
  emit()
  setTimeout(() => { bursts = bursts.filter(c => c !== id); emit() }, 2600)
}

/** Mounted once in the layout: confetti bursts. */
export function FxLayer() {
  const list = useBursts()
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden="true">
      {list.map(id => Array.from({ length: 70 }, (_, i) => (
        <motion.span key={`${id}-${i}`} className="absolute top-0 block h-3 w-2 rounded-sm"
          style={{ left: `${Math.random() * 100}%`, background: COLOURS[i % COLOURS.length] }}
          initial={{ y: -20, x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: window.innerHeight + 40, x: (Math.random() - 0.5) * 300, rotate: Math.random() * 720, opacity: [1, 1, 0.8] }}
          transition={{ duration: 1.6 + Math.random() * 0.9, ease: 'easeIn', delay: Math.random() * 0.25 }} />
      )))}
    </div>
  )
}

/** Where a unit stands: Passed (exam 40 of 50, opens the next unit) or Mastered (45 of 50 at least
 *  3 days after passing). Nothing is shown for a unit not passed yet. */
export function StatusTag({ status, size = 'sm' }: { status?: number; size?: 'sm' | 'md' }) {
  if (!status) return null
  const mastered = status >= 2
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-semibold ${size === 'md' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs'} ${mastered ? 'bg-[#2E2A12] text-gold' : 'bg-ok-bg text-ok'}`}>
      <Icon name={mastered ? 'star' : 'check'} size={size === 'md' ? 14 : 12} width={mastered ? 2 : 3} {...(mastered ? { fill: 'currentColor', stroke: 'none' } : {})} />
      {mastered ? 'Mastered' : 'Passed'}
    </span>
  )
}
