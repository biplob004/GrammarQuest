/** The steps of the standard unit page. Time is recorded per step id, so a unit or course with
 *  other steps (a custom page) just uses its own ids; STEP_LABEL names the ones we know. */
export const STEPS = [
  { id: 'learn', label: 'Learn', icon: 'book', purpose: 'See it, then find it' },
  { id: 'rules', label: 'Rules', icon: 'alert', purpose: 'Rules and watch out' },
  { id: 'notice', label: 'Examples', icon: 'eye', purpose: 'Read real sentences' },
  { id: 'practise', label: 'Practise', icon: 'pen', purpose: 'Question rounds' },
  { id: 'exam', label: 'Exam', icon: 'target', purpose: '50 questions, 40 to pass' },
] as const

// ids recorded before the parts were merged (Puzzle, Rule and Compare are now Learn)
const OLD: Record<string, string> = { review: 'Review', hook: 'Puzzle', concept: 'Rule', compare: 'Compare', session: 'Session', produce: 'Write' }
export const STEP_LABEL: Record<string, string> = { ...OLD, ...Object.fromEntries(STEPS.map(s => [s.id, s.label])) }
const ORDER = ['learn', 'rules', 'hook', 'concept', 'compare', 'session', ...STEPS.slice(1).map(s => s.id as string), 'produce', 'review']
/** A step id from an old link (?step=hook) → the part it now lives in. */
export const stepFor = (id: string | null) => (id === 'hook' || id === 'concept' || id === 'compare' ? 'learn' : id === 'produce' ? 'practise' : id)

/** "puzzle-ish" ids → readable names; unknown ids are shown capitalised. */
export const stepLabel = (id: string) => STEP_LABEL[id] ?? id.charAt(0).toUpperCase() + id.slice(1).replace(/[-_]/g, ' ')
export const byStepOrder = (a: string, b: string) => {
  const i = ORDER.indexOf(a), j = ORDER.indexOf(b)
  return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b)
}
