/** Shapes of the backend payloads (backend/content.py, backend/main.py). */

export type Token = { t: string; tag?: string; target?: boolean; punct?: boolean }
export type Sent = { text: string; tokens: Token[]; audio: string | null }
export type Hi = { text: string; audio: string | null }

export type Tag = { name: string; short: string; colour: string; icon: string; ask: string; job: string; job_hi: string; ask_hi: string }
export type Tags = { pos: Record<string, Tag>; helpers: Record<string, Tag>; roles: Record<string, Tag>; forms?: Record<string, Tag> }

// ---- lesson blocks ----
/** mode 'spot': tap the wrong words (wrong_words are indices into words); 'order': same words, wrong order */
export type HookBlock = { type: 'hook'; wrong: string; question: string; question_hi: Hi; right: string; why: string; hi: Hi; mode: 'spot' | 'order'; words: string[]; wrong_words: number[] }
export type RuleBlock = { type: 'rule'; title: string; text: string; sentences: Sent[]; hi: Hi }
export type LensesBlock = { type: 'lenses'; title: string; note: string; items: { tag: string; s: Sent; ask: string }[]; hi?: Hi }
export type SwapBlock = { type: 'swap'; title: string; before: Sent; after: Sent; note: string; hi?: Hi }
export type PairsBlock = { type: 'pairs'; title: string; note: string; items: { s: Sent; answer: string }[]; hi?: Hi }
export type TrapsBlock = { type: 'traps'; title: string; items: { wrong: string; right: string; why: string; hi: Hi }[] }
export type MachineBlock = { type: 'machine'; title: string; note: string; chunks: Token[]; hi?: Hi }
export type L1OrderBlock = { type: 'l1order'; title: string; hindi: Sent; english: Sent; note: string; hi?: Hi }
/** pick a subject; every column shows its verb form (am / is / are, have / has…) */
export type ChooserBlock = { type: 'chooser'; title: string; note: string; subjects: string[]; columns: { label: string; forms: Record<string, string>; after: string }[]; hi?: Hi }
export type When = 'habit' | 'now' | 'past' | 'future' | 'plan'
/** place each sentence on a time line */
export type TimelineBlock = { type: 'timeline'; title: string; note: string; items: { s: Sent; when: When; hi: Hi }[]; hi?: Hi }
/** cards that flip through a word's forms */
export type MorphBlock = { type: 'morph'; title: string; note: string; labels: string[]; items: { steps: string[] }[]; hi?: Hi }
/** one sentence as a statement, a question and a negative */
export type FlipBlock = { type: 'flip'; title: string; note: string; items: { statement: Sent; question: Sent; negative: Sent; hi: Hi }[]; hi?: Hi }
/** + adds one more: countable nouns turn plural, uncountable ones are measured */
export type CounterBlock = { type: 'counter'; title: string; note: string; items: { word: string; tag: string; plural: string; measure: string; measures: string; hi: Hi }[]; hi?: Hi }
export type Block = HookBlock | RuleBlock | LensesBlock | SwapBlock | PairsBlock | TrapsBlock | MachineBlock | L1OrderBlock
  | ChooserBlock | TimelineBlock | MorphBlock | FlipBlock | CounterBlock

// ---- questions ----
type Base = { id: string; gid: string; unit: string; skill: string; why: string; hi: Hi; /** what to do, in Hindi */ task_hi: Hi
  /** the task in one short English line; how to decide is in task_hi */ task_en: { do: string }
  /** a rare find: a surprising note, shown and kept in the Gem book when answered right */ gem: { note: string; hi: Hi } | null }
export type JobQ = Base & { type: 'job'; s: Sent; answer: string; options: string[] }
export type HighlightQ = Base & { type: 'highlight'; s: Sent; find: string }
export type SwapQ = Base & { type: 'swap'; s: Sent; options: string[]; answer: string }
export type PairQ = Base & { type: 'pair'; a: Sent; a_answer: string; b: Sent; b_answer: string; options: string[] }
export type GapQ = Base & { type: 'gap'; s: string; options: string[]; answer: string }
export type FixQ = Base & { type: 'fix'; wrong: string; accept: string[]; focus: string }
export type TransformQ = Base & { type: 'transform'; prompt: string; source: string; accept: string[] }
export type SortQ = Base & { type: 'sort'; words: Token[]; options: string[] }
export type OrderQ = Base & { type: 'order'; tiles: Token[]; accept: string[] }
/** a writing task, answered like a question and checked by the AI */
export type Question = JobQ | HighlightQ | SwapQ | PairQ | GapQ | FixQ | TransformQ | SortQ | OrderQ

export type Example = { id: string; s: Sent; note: string; hi: Hi }

/** memory strength of one skill group (a tag key, or a task kind such as 'gap'), 0..1 */
export type Strength = { key: string; strength: number; n: number; seen: number }
/** status: 0 not passed yet, 1 passed (exam 40 of 50), 2 mastered (45 of 50, 3+ days later); exam_today: today's try is used */
export type UnitStatus = { status: number; exam_today?: boolean; unlocked: boolean; seen: number; total: number; due: number; strength: Strength[] }
export type UnitPayload = {
  id: string; slug: string; level: number; title: string; subtitle: string
  taxonomy: 'pos' | 'roles' | 'forms'; compare: string[]; intro: Hi
  goal: string; can_do: string[]; goal_hi: Hi
  teach: Teach
  steps: { hook: Block[]; concept: Block[]; compare: Block[] }
  counts: { examples: number; practice: number }; status: UnitStatus
}

export type CourseUnit = { id: string; title: string; hint: string; compare: string; available: boolean; goal?: string } & Partial<UnitStatus>
export type CourseLevel = { n: number; name: string; subtitle: string; weeks: string; colour: string; units: CourseUnit[] }
export type Course = { title: string; levels: CourseLevel[]; review_due: number; next_unit: string }

export type RoundKind = 'practice' | 'review' | 'mistakes' | 'boss' | 'exam'
export type Round = { kind: RoundKind; unit?: string; items: Question[]; spares: Question[]; due_total?: number }

export type Profile = {
  name: string; streak: number
  played_today: boolean; answered: number; goal: Goal
  /** days the daily goal was met */ goal_days: number
  /** questions got right on a later day than a miss; writing tasks checked by the AI */ comebacks: number; written: number
  /** this week, Monday first: days that counted (day_min answers), and missed days a freeze covered */
  week: boolean[]; week_frozen: boolean[]; week_done: number; week_target: number
  freezes: number; counted_today: boolean
}
/** Today's goal: active minutes in each part (Learn, Examples, Practise). Seconds. */
export type GoalPart = { key: string; label: string; need: number; have: number; done: boolean }
export type Goal = { parts: GoalPart[]; done: boolean; progress: number; minutes: number }
export type Today = {
  goal: Goal; streak: number; counted_today: boolean
  learnt: { units: { id: string; title: string; answered: number; right: number; new: number }[]
    answers: number; right: number; written: number; gems: { gid: string; note: string }[]; minutes: number }
}
export type AnswerRes = { profile: Profile; state: { box: number; due: number } }
export type RoundRes = { units: Record<string, { before: number; after: number }>; unlocked: string[]; profile?: Profile }

export type Feedback = {
  correct: boolean; score: number; near_miss?: boolean
  /** did the answer do what the instruction asked; if not, what it missed (English and Hindi) */
  followed_task?: boolean; task_note?: string; task_note_hi?: string
  mistakes: { wrong: string; fix: string; why: string; why_hi: string }[]
  improved_version: string; tip: string; tip_hi: string
}
/** a short Hindi instruction for a page (Examples, Practise, Exam, Review), shown and spoken once */
export type UIStrings = { praise: Hi[]; encourage: Hi[]; perfect: Hi; goal_done: Hi; guides: Record<string, Hi> }
export type Player = { name: string; last_seen: number }

// ---- Learn: intro, coloured samples (tap a word to see why), then guided finds ----
/** why: token index (as a string) → the Hindi reason that word does its job (Learn is Hindi only) */
export type WordWhys = Record<string, Hi>
export type TeachSample = { s: Sent; why: WordWhys; hi: Hi }
export type TeachFind = { s: Sent; find: string; hint: Hi; why: WordWhys; hi: Hi }
export type Teach = { intro: { hi: Hi }; samples: TeachSample[]; find: TeachFind[] }

/** AI calls on this computer, per model and kind (check, chat, tts, tts-chat); cost in US dollars */
export type UsageRow = { model: string; kind: string; calls: number; tokens_in: number; tokens_out: number; cost: number; pending: number }
export type UsagePeriod = { rows: UsageRow[]; cost: number; calls: number; pending: number }
export type Usage = { today: UsagePeriod; week: UsagePeriod; all: UsagePeriod }
export type GemEntry = { gid: string; unit: string; got: boolean; q: Question | null }
