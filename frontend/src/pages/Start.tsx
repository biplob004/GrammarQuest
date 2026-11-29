import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../kit/api'
import { setUser } from '../kit/session'
import type { Player } from '../kit/types'

const BRAND = ['#5B9BFF', '#B794FF', '#FF7A7A', '#3DDC97', '#FF9F43', '#2ED3E6', '#FF70C0', '#C6E85A']

/** Start screen: type a name to play; progress is stored per name. When the server has a password
 *  (LOGIN_PASS), a new browser types it once; after that, switching player needs only the name. */
export default function Start() {
  const [name, setName] = useState('')
  const [players, setPlayers] = useState<Player[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pass, setPass] = useState('')
  const [needPass, setNeedPass] = useState(false)       // a password is set and this browser hasn't given it
  useEffect(() => {
    api.auth().then(a => {
      setNeedPass(a.required && !a.ok)
      if (a.ok) api.players().then(setPlayers).catch(() => {})
    }).catch(() => {})
  }, [])
  const start = async (n: string) => {
    if (!n.trim() || busy || (needPass && !pass)) return
    setBusy(true); setError(null)
    try { setUser((await api.login(n, pass)).name) } catch (e) { setError((e as Error).message); setBusy(false) }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); void start(name) }
  return (
    <main className="grid min-h-screen place-items-center px-4 py-12">
      <div className="flex w-full max-w-md flex-col gap-7 rounded-[2rem] border border-line bg-panel p-9 shadow-[0_32px_64px_rgba(0,0,0,0.45)]">
        <div className="flex justify-center gap-1.5" aria-hidden="true">{BRAND.map(c => <span key={c} className="h-3.5 w-3.5 rounded-[5px]" style={{ background: c }} />)}</div>
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-[20px] bg-gold font-display text-3xl font-extrabold text-gold-ink shadow-[inset_0_-5px_0_var(--color-gold-edge),0_12px_28px_rgba(255,201,60,0.25)]">G</span>
          <h1 className="m-0 font-display text-4xl font-extrabold">GrammarQuest</h1>
          <p className="m-0 text-muted">English grammar as a game. Short units, Hindi help, and a streak to keep.</p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-2.5">
          <label htmlFor="player" className="font-semibold">Your name</label>
          <input id="player" autoFocus autoComplete="nickname" maxLength={24} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Biplob"
            className="min-h-14 rounded-2xl border-2 border-line-2 bg-deep px-5 text-lg text-ink outline-none placeholder:text-faint focus:border-gold" />
          {needPass && (
            <>
              <label htmlFor="pass" className="mt-2 font-semibold">Password <span className="font-normal text-muted">· पासवर्ड</span></label>
              <input id="pass" type="password" autoComplete="current-password" value={pass} onChange={e => setPass(e.target.value)}
                className="min-h-14 rounded-2xl border-2 border-line-2 bg-deep px-5 text-lg text-ink outline-none placeholder:text-faint focus:border-gold" />
            </>
          )}
          {error && <p role="alert" className="m-0 text-sm font-semibold text-[#FF9A9A]">{error}</p>}
          <button type="submit" disabled={!name.trim() || busy || (needPass && !pass)}
            className="mt-1.5 min-h-14 rounded-2xl bg-gold font-display text-lg font-bold text-gold-ink shadow-[inset_0_-4px_0_var(--color-gold-edge)] disabled:bg-[#262B52] disabled:text-faint disabled:shadow-none">
            {busy ? 'Starting…' : name.trim() ? `Start as ${name.trim()}` : 'Start'}
          </button>
          <p className="m-0 text-[13px] text-muted">{needPass
            ? 'Ask your teacher or parent for the password. You type it only once on this device. पासवर्ड टीचर या मम्मी-पापा से पूछो, इस device पर बस एक बार डालना है।'
            : 'Your progress and mistakes are saved under this name.'}</p>
        </form>
        {players.length > 0 && (
          <section aria-labelledby="cont" className="flex flex-col gap-2.5">
            <h2 id="cont" className="m-0 font-display text-[13px] font-semibold uppercase tracking-[0.1em] text-faint">Continue as</h2>
            <div className="flex flex-wrap gap-2">
              {players.map(p => (
                <button key={p.name} onClick={() => start(p.name)} disabled={busy}
                  className="inline-flex min-h-12 items-center gap-2.5 rounded-full border border-line-2 bg-raised py-1 pl-1.5 pr-4 font-semibold hover:border-gold">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-blue font-display font-extrabold text-ground">{[...p.name][0]?.toUpperCase()}</span>{p.name}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
