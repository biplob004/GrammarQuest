import { useEffect, useRef, useState, type FormEvent, type PointerEvent as RPointerEvent } from 'react'
import { AnimatePresence, animate, motion, useDragControls, useMotionValue } from 'framer-motion'
import Markdown from 'react-markdown'
import { api } from './api'
import { getChatFocus, getScreen, useChatFocus } from './chatFocus'
import { useLlm } from './hooks'
import { Icon } from './icons'
import { refreshLimits, useLimits } from './limits'
import { LiveSpeaker } from './Speaker'
import { useSettings } from './settings'
import { stopVoice } from './voice'

type Msg = { role: 'user' | 'assistant'; content: string }

/** Quick starts: [chip label, what gets asked]. */
const SUGGESTIONS: [string, string][] = [
  ['Explain in Hindi', 'इस page पर जो सिखाया जा रहा है, उसे आसान Hindi में step by step समझाइए: पहले rule, फिर एक छोटा example। Grammar के terms English में ही रखिए।'],
  ['More examples', 'इस page के topic पर office और रोज़ के काम से 3-4 नए English examples दीजिए। हर example में ज़रूरी शब्द दिखाइए और Hindi में बताइए कि वह वहाँ क्यों है।'],
  ['Common mistakes', 'Hindi बोलने वाले इस topic में कौन सी 2-3 आम गलतियाँ करते हैं? हर गलती के लिए गलत और सही English sentence दिखाइए, और Hindi में बताइए कि यह गलती क्यों होती है।'],
  ['Quiz me', 'इस page पर एक छोटा सवाल पूछकर मुझे check कीजिए। सवाल English में पूछिए और जवाब अभी मत बताइए। मेरे जवाब के बाद Hindi में बताइए कि मैं सही हूँ या नहीं, और क्यों।'],
]

/** The text of the page as the learner sees it, without the chat itself. */
function pageText() {
  const main = document.querySelector('main') as HTMLElement | null
  if (!main) return ''
  let t = main.innerText
  const chat = main.querySelector('[data-chat]') as HTMLElement | null
  if (chat) t = t.replace(chat.innerText, '')
  return t.replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * "Ask a doubt" chat for the unit on screen. It starts empty every time it opens; the AI sees only
 * this unit's lesson, the question on screen and this conversation. Nothing is saved anywhere:
 * closing the panel or leaving the page forgets it.
 */
export function ChatDock({ unit, step, title }: { unit: string; step: string; title: string }) {
  const [open, setOpen] = useState(false)
  const [min, setMin] = useState(false)          // minimised: just the header, the chat is kept
  const [voiceMode, setVoiceMode] = useState(() => { try { return localStorage.getItem('gq-chat-voice') === '1' } catch { return false } })
  const [auto, setAuto] = useState<{ i: number; key: number } | null>(null)   // which reply voice mode should speak
  const voiceOn = useSettings().voice
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const llm = useLlm()
  const limits = useLimits()
  const ttsOff = limits.tts.reached                // today's speech limit is used up: no voice mode
  const voice = voiceMode && !ttsOff               // voice mode as it works now (the saved choice returns tomorrow)
  const [toast, setToast] = useState<string | null>(null)
  const focus = useChatFocus()
  const end = useRef<HTMLDivElement>(null)
  // drag the panel by its header so it can be moved off whatever it covers; it stays where it was left
  const drag = useDragControls()
  const bounds = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const grab = (e: RPointerEvent) => { if (!(e.target as HTMLElement).closest('button')) drag.start(e) }
  const home = () => { void animate(x, 0); void animate(y, 0) }

  useEffect(() => { setOpen(false) }, [unit, step])           // a new page starts fresh
  useEffect(() => { if (!open) { setMin(false); setMsgs([]); setText(''); setErr(null); setAuto(null) } }, [open])
  useEffect(() => {                                           // the speech limit ran out: voice mode off (until tomorrow)
    if (ttsOff) stopVoice()
  }, [ttsOff])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, busy])

  const send = async (e?: FormEvent, preset?: string) => {
    e?.preventDefault()
    const q = (preset ?? text).trim()
    if (!q || busy) return
    const next: Msg[] = [...msgs, { role: 'user', content: q }]
    setMsgs(next); setText(''); setBusy(true); setErr(null)
    try {
      const f = getChatFocus()
      const r = await api.chat({ unit, step, gid: f?.gid, answered: f?.answered, answer: f?.answer, correct: f?.correct, screen: `${pageText()}\n\nDetails:\n${getScreen()}`.slice(0, 8000), voice: voiceOn && voice, messages: next })
      setMsgs([...next, { role: 'assistant', content: r.reply }])
      if (voice) setAuto({ i: next.length, key: Date.now() })
    } catch (x) { setErr((x as Error).message) }
    setBusy(false)
  }

  const openChat = async () => {
    const l = await refreshLimits()
    if (l.llm.reached) { setToast(l.llm.message); return }
    setToast(null)
    setOpen(true)
  }

  const toggleVoice = () => {
    if (ttsOff) return
    const on = !voiceMode
    setVoiceMode(on)
    try { localStorage.setItem('gq-chat-voice', on ? '1' : '0') } catch { /* private mode */ }
    if (!on) { stopVoice(); setAuto(null); return }
    let last = -1                                   // turning it on reads the latest reply now
    msgs.forEach((m, i) => { if (m.role === 'assistant') last = i })
    if (last >= 0) setAuto({ i: last, key: Date.now() })
  }

  if (llm === false) return null
  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}
            whileHover={{ y: -3 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', bounce: 0.4, duration: 0.4 }}
            onClick={() => void openChat()} data-chat aria-label="Ask a doubt" title="Ask a doubt about this page"
            className="group fixed bottom-6 right-6 z-40 flex items-center gap-3 rounded-3xl rounded-br-md bg-blue py-2 pl-2 pr-5 text-left text-ground shadow-[0_6px_0_rgba(0,0,0,0.3),0_10px_30px_rgba(91,140,255,0.35)]">
            {/* a soft ring that pulses twice when the button shows up, so it is noticed without nagging */}
            <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-3xl rounded-br-md border-2 border-blue"
              initial={{ opacity: 0.8, scale: 1 }} animate={{ opacity: 0, scale: 1.25 }} transition={{ duration: 1.4, repeat: 1, ease: 'easeOut' }} />
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-ground/15 transition-transform group-hover:-rotate-12">
              <Icon name="chat" size={20} />
            </span>
            <span className="font-display text-[16px] font-bold">Ask</span>
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && !open && (
          <motion.div role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
            className="fixed bottom-24 right-6 z-50 flex max-w-[min(340px,calc(100vw-3rem))] items-start gap-2.5 rounded-2xl border border-line-2 bg-panel px-4 py-3 text-[15px] leading-relaxed text-ink shadow-2xl">
            <span className="mt-0.5 shrink-0 text-gold"><Icon name="clock" size={18} /></span>
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
      <div ref={bounds} aria-hidden className="pointer-events-none fixed inset-2 -z-10" />
      <AnimatePresence>
        {open && (
          <motion.aside data-chat role="dialog" aria-label="Ask a doubt" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
            drag dragListener={false} dragControls={drag} dragConstraints={bounds} dragMomentum={false} dragElastic={0} style={{ x, y }}
            className={`fixed bottom-4 right-4 z-50 flex ${min ? 'h-auto' : 'h-[min(620px,calc(100vh-6rem))]'} w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-line-2 bg-panel shadow-2xl`}>
            <header onPointerDown={grab} onDoubleClick={e => { if (!(e.target as HTMLElement).closest('button')) home() }}
              title="Drag to move · double-click to put it back"
              className="flex cursor-grab touch-none select-none items-center gap-3 border-b border-line px-5 py-4 active:cursor-grabbing">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue text-ground"><Icon name="chat" size={18} /></span>
              <div className="min-w-0 flex-1">
                <div className="font-display font-bold">Ask a doubt</div>
                <div className="truncate text-xs text-faint">Unit {unit} · {title}{focus ? ' · about the question on screen' : ''}</div>
              </div>
              {voiceOn && (
                <button onClick={toggleVoice} aria-pressed={voice} disabled={ttsOff}
                  title={ttsOff ? limits.tts.message : voice ? 'Voice mode on: replies are read aloud' : 'Voice mode off'}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${voice ? 'border-blue bg-blue text-ground' : 'border-line-2 text-muted enabled:hover:text-ink'}`}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M11 5 6 9H3v6h3l5 4V5z" />{voice ? <path d="M15.5 8.5a5 5 0 0 1 0 7" /> : <path d="m16 9 5 6m0-6-5 6" />}
                  </svg>
                  Voice
                </button>
              )}
              <button onClick={() => setMin(m => !m)} aria-label={min ? 'Restore chat' : 'Minimise chat'} title={min ? 'Restore' : 'Minimise'} aria-expanded={!min}
                className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-raised"><Icon name={min ? 'restore' : 'minus'} /></button>
              <button onClick={() => setOpen(false)} aria-label="Close chat" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-raised"><Icon name="x" /></button>
            </header>
            <div className={`${min ? 'hidden' : 'flex'} flex-1 flex-col gap-3 overflow-y-auto p-5`}>
              {msgs.length === 0 && (
                <div className="flex flex-col gap-3">
                  <p className="m-0 text-[15px] text-muted">Ask anything about what’s on this page, in English or Hindi. This chat isn’t saved.</p>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTIONS.map(([label, ask]) => (
                      <button key={label} onClick={() => void send(undefined, ask)} disabled={busy}
                        className="rounded-full border border-line-2 bg-section px-3.5 py-2 text-sm font-semibold text-ink-2 hover:border-blue hover:text-ink">{label}</button>
                    ))}
                  </div>
                </div>
              )}
              {msgs.map((m, i) => m.role === 'user'
                ? <div key={i} className="max-w-[88%] self-end whitespace-pre-wrap rounded-2xl bg-blue px-4 py-2.5 text-[15px] leading-relaxed text-ground">{m.content}</div>
                : (
                  <div key={i} className="group relative max-w-[85%] self-start rounded-2xl bg-raised px-4 py-2.5">
                    <Reply text={m.content} />
                    {voice && (
                      <div className="absolute bottom-1 left-full ml-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 has-[[data-active]]:opacity-100">
                        <LiveSpeaker text={m.content} autoKey={auto?.i === i ? auto.key : 0} />
                      </div>
                    )}
                  </div>
                ))}
              {busy && <div className="self-start rounded-2xl bg-raised px-4 py-2.5 text-muted">Thinking…</div>}
              {err && <div className="rounded-xl bg-bad-bg p-3 text-sm text-[#FFD7D7]">{err}</div>}
              <div ref={end} />
            </div>
            <form onSubmit={send} className={`${min ? 'hidden' : 'flex'} gap-2 border-t border-line p-3`}>
              <label htmlFor="doubt" className="sr-only">Your question</label>
              <input id="doubt" value={text} onChange={e => setText(e.target.value)} placeholder="Type your doubt…" autoFocus maxLength={1000}
                className="min-h-12 min-w-0 flex-1 rounded-xl border-2 border-line-2 bg-deep px-4 text-ink outline-none placeholder:text-faint focus:border-blue" />
              <button type="submit" disabled={!text.trim() || busy} aria-label="Send"
                className="grid h-12 w-12 place-items-center rounded-xl bg-blue text-ground disabled:opacity-40"><Icon name="arrow" /></button>
            </form>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  )
}

/** A tutor reply: light markdown (bold, lists, paragraphs), styled for the narrow chat panel. */
function Reply({ text }: { text: string }) {
  return (
    <div className="text-[15px] leading-relaxed text-ink [&>*+*]:mt-2.5">
      <Markdown
        disallowedElements={['img', 'table', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']} unwrapDisallowed
        components={{
          p: ({ children }) => <p className="m-0 whitespace-pre-wrap">{children}</p>,
          strong: ({ children }) => <strong className="font-bold text-gold">{children}</strong>,
          em: ({ children }) => <em className="text-ink-2">{children}</em>,
          ul: ({ children }) => <ul className="m-0 flex list-disc flex-col gap-1 pl-5 marker:text-faint">{children}</ul>,
          ol: ({ children }) => <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 marker:text-faint">{children}</ol>,
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          code: ({ children }) => <code className="rounded bg-section px-1.5 py-0.5 font-semibold">{children}</code>,
          a: ({ children }) => <span className="underline">{children}</span>,
        }}>
        {text}
      </Markdown>
    </div>
  )
}
