/** What is on screen right now, for the doubt chat: the open question and visible content snippets. */
import { useEffect, useSyncExternalStore } from 'react'

type Focus = { gid: string; answered: boolean; answer?: string; correct?: boolean } | null
let focus: Focus = null
const screen = new Map<string, string>()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

export function setChatFocus(f: Focus) {
  if (JSON.stringify(f) === JSON.stringify(focus)) return
  focus = f
  emit()
}
export const getChatFocus = () => focus
export const useChatFocus = () => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => focus)

/** Text of everything currently shown, in the order it was registered. */
export const getScreen = () => [...screen.values()].join('\n').slice(0, 4000)

/** Register a piece of visible content while the component is mounted (and while `text` is current). */
export function useScreenText(key: string, text: string | null | undefined) {
  useEffect(() => {
    if (!text) return
    screen.set(key, text)
    return () => { screen.delete(key) }
  }, [key, text])
}
