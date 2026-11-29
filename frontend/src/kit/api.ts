import { markLimit } from './limits'
import { authFetch } from './session'
import type {
  AnswerRes, Course, Example, Feedback, GemEntry, Player, Profile, Round, RoundKind, RoundRes, Tags, Usage, Today, UIStrings, UnitPayload,
} from './types'

export type AudioStatus = { total: number; ready: number; running: boolean; failed: number }

async function j<T>(r: Response): Promise<T> {
  if (!r.ok) {
    let msg = `${r.status}`
    try { msg = (await r.json()).detail ?? msg } catch { /* not json */ }
    throw Object.assign(new Error(msg), { status: r.status })
  }
  return r.json()
}

const get = <T>(url: string) => authFetch(url).then(r => j<T>(r))
const post = <T>(url: string, body?: unknown) =>
  authFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }).then(r => j<T>(r))

const once = new Map<string, Promise<unknown>>()
function cached<T>(url: string): Promise<T> {
  if (!once.has(url)) once.set(url, fetch(url).then(r => j<T>(r)).catch(e => { once.delete(url); throw e }))
  return once.get(url) as Promise<T>
}

export const api = {
  login: (name: string, password = '') => post<{ name: string; new: boolean; claimed: number }>('/api/login', { name, password }),
  /** Whether a password is needed, and whether this browser has already given it. */
  auth: () => fetch('/api/auth').then(r => j<{ required: boolean; ok: boolean }>(r)),
  players: () => fetch('/api/users').then(r => j<Player[]>(r)),
  /** Activity log (page views, finished rounds). Fire and forget. */
  activity: (kind: string, detail = '') => { void post('/api/activity', { kind, detail }).catch(() => {}) },
  profile: () => get<Profile>('/api/profile'),
  today: () => get<Today>('/api/today'),
  course: () => get<Course>('/api/course'),
  tags: () => cached<Tags>('/api/tags'),
  ui: () => cached<UIStrings>('/api/ui'),
  status: () => cached<{ llm: boolean }>('/api/status'),
  unit: (id: string) => get<UnitPayload>(`/api/units/${id}`),
  examples: (id: string, page = 0) => get<{ items: Example[]; total: number; more: boolean }>(`/api/units/${id}/examples?n=8&page=${page}`),
  /** The unit's Hindi clips: how many are made; `loadAudio` makes the missing ones on the server. */
  audioStatus: (id: string) => get<AudioStatus>(`/api/units/${id}/audio`),
  loadAudio: (id: string) => post<AudioStatus>(`/api/units/${id}/audio`),
  round: (id: string) => post<Round>(`/api/units/${id}/round`),
  exam: (id: string) => post<Round>(`/api/units/${id}/exam`),
  review: () => get<Round>('/api/review'),
  mistakes: () => get<Round>('/api/mistakes'),
  recall: () => get<{ right: number; total: number; gap_days: number; weeks: { start: string; right: number; total: number }[] }>('/api/recall'),
  gems: () => get<{ gems: GemEntry[] }>('/api/gems'),
  usage: () => get<Usage>('/api/usage'),
  /** Today's AI limits (whole app): speech (tts) and text (llm). */
  limits: () => get<Record<'tts' | 'llm', { used: number; limit: number; reached: boolean; message: string }>>('/api/limits'),
  answer: (a: { gid: string; kind: RoundKind; correct: boolean; answer?: string; expected?: string; sure?: boolean }) =>
    post<AnswerRes>('/api/answer', a),
  /** The learner's right answer was a guess: it comes back tomorrow instead of moving up. */
  guess: (gid: string) => post<{ state: { box: number } }>('/api/answer/guess', { gid }),
  finish: (kind: RoundKind, results: { gid: string; correct: boolean }[]) => post<RoundRes>('/api/rounds', { kind, results }),
  /** AI check of a typed answer. With `gid` the server adds the question's full context (unit, kind,
   *  instruction, hint, grammar point, correct answers); otherwise send the task yourself. */
  check: (body: { answer: string; gid?: string; task?: string; concept?: string; references?: string[] }) => post<Feedback>('/api/check', body),
  /** Active seconds on a unit, split by kind (learn / examples / practice / writing / review). */
  time: (unit: string, kind: string, seconds: number) => { void post('/api/time', { unit, kind, seconds }).catch(() => {}) },
  timeSummary: () => get<{ units: Record<string, Record<string, number>>; today: number; total: number }>('/api/time'),
  /** Doubt chat. Stateless: send the whole open conversation each time. */
  chat: (body: { unit: string; step: string; gid?: string; answered?: boolean; answer?: string; correct?: boolean; screen?: string; voice?: boolean; messages: { role: 'user' | 'assistant'; content: string }[] }) =>
    post<{ reply: string }>('/api/chat', body).catch((e: Error & { status?: number }) => { if (e.status === 429) markLimit('llm', e.message); throw e }),
  /** On-demand speech for chat replies: split into parts, then speak each part (audio comes back in memory). */
  speakParts: (text: string) => post<{ parts: { text: string; lang: 'hi' | 'en' }[] }>('/api/speak/parts', { text }),
  speakPart: async (text: string, lang: string) => {
    const r = await authFetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang }) })
    if (r.status === 429) {
      let msg = ''
      try { msg = (await r.json()).detail ?? '' } catch { /* not json */ }
      markLimit('tts', msg)
    }
    if (!r.ok) throw new Error(`${r.status}`)
    return URL.createObjectURL(await r.blob())
  },
}
