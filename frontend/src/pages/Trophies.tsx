import { api } from '../kit/api'
import { StatusTag } from '../kit/fx'
import { useState } from 'react'
import { useAsync } from '../kit/hooks'
import { Icon } from '../kit/icons'
import { useProfile } from '../kit/profile'
import { Bar, ErrorNote, Loading, Panel, Say, Tip } from '../kit/ui'
import { questionText } from '../play/Results'
import type { GemEntry, Profile, Usage } from '../kit/types'
import { fmtTime } from '../kit/time'
import { byStepOrder, stepLabel } from '../kit/steps'

type BadgeCtx = { p: Profile; passed: number; mastered: number; gems: number; recalled: number }
const BADGES: { icon: string; name: string; how: string; got: (c: BadgeCtx) => boolean }[] = [
  { icon: 'target', name: 'Goal getter', how: 'Finish one daily goal: time in all four parts', got: c => c.p.goal_days >= 1 },
  { icon: 'check', name: 'First pass', how: 'Pass a unit: 40 of 50 right in its exam', got: c => c.passed >= 1 },
  { icon: 'retry', name: 'Comeback', how: 'Get 10 questions right that you had missed on an earlier day', got: c => c.p.comebacks >= 10 },
  { icon: 'flame', name: 'Week of goals', how: 'Reach a 7-day streak', got: c => c.p.streak >= 7 },
  { icon: 'layers', name: 'Long memory', how: 'Get 20 questions right 3 or more days after you last saw them', got: c => c.recalled >= 20 },
  { icon: 'crown', name: 'First mastered', how: 'Master a unit: 45 of 50 in its exam, 3 or more days after passing it', got: c => c.mastered >= 1 },
  { icon: 'box', name: 'Gem collector', how: 'Find 10 gems', got: c => c.gems >= 10 },
]

export default function Trophies() {
  const p = useProfile()
  const { data: c, error } = useAsync(() => api.course(), [])
  const { data: t } = useAsync(() => api.timeSummary(), [])
  const { data: rc } = useAsync(() => api.recall(), [])
  const { data: gb } = useAsync(() => api.gems(), [])
  const { data: us } = useAsync(() => api.usage(), [])
  if (error) return <ErrorNote msg={error} />
  if (!p || !c) return <Loading />
  const units = c.levels.flatMap(l => l.units).filter(u => u.available)
  const passed = units.filter(u => (u.status ?? 0) >= 1).length
  const mastered = units.filter(u => (u.status ?? 0) >= 2).length
  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 font-display text-4xl font-extrabold">Trophy room</h1>
      {rc && <Recall r={rc} />}
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <Tip className="rounded-[1.75rem]" tip={<>Days in a row you finished the daily goal (time in all four parts). Five goal days in a week earn a freeze, which covers one missed day.{p.freezes ? ` You have ${p.freezes}.` : ''}</>}>
          <Panel className="flex h-full items-center gap-4 p-5"><Icon name="flame" size={36} className="text-streak" /><div><div className="font-display text-2xl font-bold">{p.streak} day{p.streak === 1 ? '' : 's'}</div><div className="text-sm text-muted">streak</div></div></Panel>
        </Tip>
        <Tip className="rounded-[1.75rem]" tip={<><b className="text-ok">Passed</b>: 40 of 50 right in a unit’s exam (one try a day). It opens the next unit. <b className="text-gold">Mastered</b>: 45 of 50 again, 3 or more days after passing.</>}>
          <Panel className="flex h-full items-center gap-4 p-5"><Icon name="check" size={36} width={3} className="text-ok" /><div><div className="font-display text-2xl font-bold">{passed} / {units.length}</div><div className="text-sm text-muted">units passed{mastered ? ` · ${mastered} mastered` : ''}</div></div></Panel>
        </Tip>
        <Tip className="rounded-[1.75rem]" tip="Every time you have answered a question, right or wrong: sessions, exams, practice and review. The same question answered again counts again.">
          <Panel className="flex h-full items-center gap-4 p-5"><Icon name="target" size={36} className="text-gold" /><div><div className="font-display text-2xl font-bold">{p.answered}</div><div className="text-sm text-muted">answers</div></div></Panel>
        </Tip>
      </div>
      {gb && <GemBook gems={gb.gems} />}
      <Badges ctx={{ p, passed, mastered, gems: gb?.gems.filter(g => g.got).length ?? 0, recalled: rc?.right ?? 0 }} />
      <Panel className="p-6">
        <div className="mb-4 flex flex-wrap items-baseline gap-3">
          <h2 className="m-0 font-display text-2xl font-bold">Units and time spent</h2>
          <span className="ml-auto text-sm text-muted">Today {fmtTime(t?.today)} · total {fmtTime(t?.total)}{t?.units.all?.review ? ` · review ${fmtTime(t.units.all.review)}` : ''}</span>
        </div>
        <div className="flex flex-col gap-2">
          {units.map(u => {
            const spent = Object.entries(t?.units[u.id] ?? {}).filter(([, sec]) => sec > 0).sort(([a], [b]) => byStepOrder(a, b))
            const total = spent.reduce((n, [, sec]) => n + sec, 0)
            return (
              <div key={u.id} className="flex flex-col gap-2.5 rounded-2xl bg-section px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-display font-bold text-faint">{u.id}</span>
                  <span className="font-semibold">{u.title}</span>
                  <StatusTag status={u.status} />
                  <span className="ml-auto text-sm text-muted">{u.seen}/{u.total} questions met{total ? ` · ${fmtTime(total)} in all` : ''}</span>
                </div>
                {spent.length > 0
                  ? <div className="flex flex-wrap gap-2">
                      {spent.map(([kind, sec]) => (
                        <span key={kind} className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-raised px-3 py-1 text-sm">
                          <span className="font-semibold text-ink-2">{stepLabel(kind)}:</span><span className="tabular-nums text-ink">{fmtTime(sec)}</span>
                        </span>
                      ))}
                    </div>
                  : <span className="text-sm text-faint">No time yet</span>}
              </div>
            )
          })}
        </div>
      </Panel>
      {us && <UsagePanel u={us} />}
    </div>
  )
}

/** The headline number: what is still remembered days later. Time in the app is not the goal. */
function Recall({ r }: { r: { right: number; total: number; gap_days: number; weeks: { start: string; right: number; total: number }[] } }) {
  const pct = r.total ? Math.round((r.right / r.total) * 100) : null
  const max = Math.max(1, ...r.weeks.map(w => w.total))
  return (
    <Panel className="flex flex-wrap items-center gap-6 p-6">
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-1">
        <div className="font-display text-[13px] font-semibold uppercase tracking-[0.1em] text-faint">Long-term memory</div>
        {pct === null
          ? <><div className="font-display text-2xl font-bold">Not yet</div>
              <p className="m-0 text-sm text-muted">This shows how often you get a question right when you meet it again {r.gap_days} or more days later. Your review deck brings them back.</p></>
          : <><div className="font-display text-4xl font-extrabold text-ok">{pct}%</div>
              <p className="m-0 text-sm text-muted">of questions remembered {r.gap_days}+ days after you last saw them ({r.right} of {r.total}). This is the number that shows the learning is sticking.</p></>}
      </div>
      <div className="flex h-20 items-end gap-2" role="img" aria-label="Long-term memory by week">
        {r.weeks.map(w => (
          <div key={w.start} className="flex w-7 flex-col items-center gap-1" title={`Week of ${w.start}: ${w.right}/${w.total}`}>
            <div className="flex w-full flex-col justify-end overflow-hidden rounded-md bg-[#262B52]" style={{ height: `${12 + (w.total / max) * 52}px` }}>
              <div className="w-full bg-ok" style={{ height: `${w.total ? (w.right / w.total) * 100 : 0}%` }} />
            </div>
            <span className="text-[10px] text-faint">{w.start.slice(5).replace('-', '/')}</span>
          </div>
        ))}
      </div>
    </Panel>
  )
}

function GemBook({ gems }: { gems: GemEntry[] }) {
  const got = gems.filter(g => g.got && g.q)
  return (
    <Panel className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="m-0 flex items-center gap-2 font-display text-2xl font-bold"><span className="text-gold"><Icon name="sparkles" size={22} /></span>Gem book</h2>
        <span className="text-sm text-muted">{got.length} of {gems.length} found. Gems are rare questions that turn up now and then; answer one right to keep it.</span>
      </div>
      <Bar value={got.length / (gems.length || 1)} colour="#FFC93C" />
      {got.length > 0 && (
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {got.map(g => (
            <div key={g.gid} className="flex flex-col gap-2 rounded-2xl border border-[#5A4E1C] bg-[#211D0E] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-faint">Unit {g.unit}</div>
              <div className={`font-display text-lg font-semibold ${g.q!.type === 'fix' ? 'text-[#FF9A9A] line-through decoration-1' : 'text-ink'}`}>{questionText(g.q!)}</div>
              <div className="flex items-start gap-3"><p lang="hi" className="m-0 flex-1 font-hindi text-[16px] leading-relaxed text-ink-2">{g.q!.gem?.hi.text}</p><Say hi={g.q!.gem?.hi} size="sm" /></div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  )
}

/** Small badge cards; hover (or focus) one to see how to get it. */
function Badges({ ctx }: { ctx: BadgeCtx }) {
  const got = BADGES.filter(b => b.got(ctx)).length
  return (
    <Panel className="flex flex-col gap-4 p-6">
      <div className="flex items-baseline gap-3">
        <h2 className="m-0 font-display text-2xl font-bold">Badges</h2>
        <span className="text-sm text-muted">{got} of {BADGES.length}</span>
      </div>
      <ul className="m-0 grid list-none gap-2.5 p-0" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))' }}>
        {BADGES.map(b => {
          const on = b.got(ctx)
          return (
            <li key={b.name} tabIndex={0} aria-label={`${b.name}: ${on ? 'earned' : 'not yet'}. ${b.how}.`}
              className={`group relative flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center outline-none focus-visible:ring-2 focus-visible:ring-gold ${on ? 'border-[#5A4E1C] bg-[#211D0E]' : 'border-[#23284D] bg-section'}`}>
              <span className={`grid h-9 w-9 place-items-center rounded-xl ${on ? 'bg-gold text-gold-ink' : 'bg-raised text-faint'}`}>
                <Icon name={on ? b.icon : 'lock'} size={18} />
              </span>
              <span className={`text-[13px] font-semibold leading-tight ${on ? 'text-ink' : 'text-muted'}`}>{b.name}</span>
              <span role="tooltip"
                className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-48 -translate-x-1/2 rounded-lg border border-line bg-raised px-3 py-2 text-xs leading-snug text-ink-2 opacity-0 shadow-xl transition group-hover:opacity-100 group-focus:opacity-100">
                {on ? <b className="mb-0.5 block text-ok">Earned</b> : null}{b.how}
              </span>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}


const KIND: Record<string, string> = { check: 'Answer checker', chat: 'Doubt chat', tts: 'Speech: course clips', 'tts-chat': 'Speech: chat replies' }
const usd = (n: number) => n === 0 ? '$0' : n < 0.0001 ? `$${Number(n.toPrecision(2))}` : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`
const num = (n: number) => n.toLocaleString('en-IN')

/** What the AI cost: tokens and US dollars per model and use, from what OpenRouter reports. */
function UsagePanel({ u }: { u: Usage }) {
  const [period, setPeriod] = useState<keyof Usage>('all')
  const p = u[period]
  const tabs: [keyof Usage, string][] = [['today', 'Today'], ['week', 'Last 7 days'], ['all', 'All time']]
  return (
    <Panel className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="m-0 font-display text-2xl font-bold">AI usage and cost</h2>
        <div role="tablist" aria-label="Period" className="ml-auto inline-flex rounded-2xl border border-line-2 bg-deep p-1">
          {tabs.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={period === k} onClick={() => setPeriod(k)}
              className={`rounded-xl px-3.5 py-1.5 text-sm font-semibold transition ${period === k ? 'bg-gold text-gold-ink' : 'text-ink-2 hover:bg-raised hover:text-ink'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <span className="font-display text-3xl font-bold tabular-nums">{usd(p.cost)}</span>
        <span className="text-sm text-muted">{num(p.calls)} AI call{p.calls === 1 ? '' : 's'}{p.pending ? ` · cost of ${p.pending} still on its way` : ''}</span>
      </div>
      {p.rows.length === 0 ? <p className="m-0 text-muted">No AI calls in this period.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-[15px]">
            <thead>
              <tr className="text-sm text-faint">
                <th className="py-2 pr-3 font-semibold">Model</th><th className="py-2 pr-3 font-semibold">Used for</th>
                <th className="py-2 pr-3 text-right font-semibold">Calls</th><th className="py-2 pr-3 text-right font-semibold">Tokens in</th>
                <th className="py-2 pr-3 text-right font-semibold">Tokens out</th><th className="py-2 text-right font-semibold">Cost</th>
              </tr>
            </thead>
            <tbody>
              {p.rows.map(r => (
                <tr key={r.model + r.kind} className="border-t border-line">
                  <td className="py-2.5 pr-3 font-semibold">{r.model}</td>
                  <td className="py-2.5 pr-3 text-ink-2">{KIND[r.kind] ?? r.kind}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{num(r.calls)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{num(r.tokens_in)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{num(r.tokens_out)}</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums">{usd(r.cost)}{r.pending ? <span className="text-faint"> +{r.pending}?</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="m-0 text-sm text-faint">For everyone using the app on this computer. Costs come from OpenRouter; a speech clip’s cost arrives a few seconds after it is made. Saved clips replay for free.</p>
    </Panel>
  )
}
