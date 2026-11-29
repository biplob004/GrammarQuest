import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../kit/api'
import { noteReviewDue } from '../kit/data'
import { StatusTag } from '../kit/fx'
import { learntText, useToday } from '../kit/goal'
import { useAsync } from '../kit/hooks'
import { Icon } from '../kit/icons'
import { useProfile } from '../kit/profile'
import { Bar, ButtonLink, ErrorNote, Eyebrow, Loading, Panel } from '../kit/ui'
import type { CourseUnit } from '../kit/types'
import { GoalRing } from './Layout'

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const mins = (sec: number) => Math.floor(sec / 60)

/** Today: the daily goal (time in each part), what was learnt so far, and the current world. */
export default function Home() {
  const { data: c, error } = useAsync(() => api.course().then(x => { noteReviewDue(x.review_due); return x }), [])
  const p = useProfile()
  const t = useToday()
  const [allWorlds, setAllWorlds] = useState(false)
  if (error) return <ErrorNote msg={error} />
  if (!c) return <Loading />
  const units = c.levels.flatMap(l => l.units)
  const next = units.find(u => u.id === c.next_unit) ?? units[0]
  const lvl = c.levels.find(l => l.units.some(u => u.id === next.id))!
  const due = c.review_due
  const goal = t?.goal
  const did = t && (t.learnt.answers > 0 || t.learnt.minutes > 0)
  const unitLink = `/unit/${next.id}`
  return (
    <div className="flex flex-col gap-7">
      <Panel className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-7">
        <div className="flex items-center gap-4">
          <div className="relative grid place-items-center">
            <GoalRing value={goal?.progress ?? 0} done={!!goal?.done} size={52} />
            <span className="absolute text-xs font-semibold text-ink-2">{goal?.done ? <Icon name="check" size={16} className="text-ok" /> : `${Math.round((goal?.progress ?? 0) * 100)}%`}</span>
          </div>
          <div className="min-w-0">
            <div className="text-sm text-muted">Today’s goal · {goal ? mins(goal.parts.reduce((n, x) => n + x.need, 0)) : '…'} minutes</div>
            <h1 className="m-0 font-display text-2xl font-semibold leading-snug">{goal?.done ? 'Done for today' : `Unit ${next.id}: ${next.title}`}</h1>
          </div>
        </div>

        {goal && (
          <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {goal.parts.map(part => (
              <Link key={part.key} to={`${unitLink}?step=${part.key}`} className="group flex flex-col gap-1.5 text-ink no-underline">
                <span className="flex items-center gap-2 text-[15px]">
                  <span className="text-ink-2 group-hover:text-ink">{part.label}</span>
                  {part.done && <Icon name="check" size={14} className="text-ok" />}
                  <span className="ml-auto text-sm text-faint tabular-nums">{mins(part.have)} / {mins(part.need)} min</span>
                </span>
                <Bar value={part.have / part.need} colour={part.done ? '#3DDC97' : '#FFC93C'} className="h-1" />
              </Link>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {due > 0 && <ButtonLink to="/review" kind={goal?.done ? 'soft' : 'gold'}><Icon name="layers" size={16} />Review {due} first</ButtonLink>}
          <ButtonLink to={unitLink} kind={due > 0 || goal?.done ? 'soft' : 'gold'}>
            <Icon name="play" fill="currentColor" stroke="none" size={15} />{goal?.done ? 'Keep going' : (next.seen ?? 0) > 0 ? `Continue Unit ${next.id}` : `Start Unit ${next.id}`}
          </ButtonLink>
        </div>

        {did && t && <p className="m-0 border-t border-line pt-4 text-[15px] leading-relaxed text-muted">{learntText(t)}</p>}
      </Panel>

      {p && p.answered > 0 && (
        <Panel className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-x-8 gap-y-3 px-6 py-4" aria-label="Your week">
          <span className="inline-flex items-center gap-2.5">
            <span className={p.counted_today ? 'text-streak' : 'text-faint'}><Icon name="flame" size={22} /></span>
            <b className="font-display text-lg">{p.streak}-day streak</b>
          </span>
          <span className="inline-flex items-center gap-3">
            <span className="flex gap-1.5">{p.week.map((d, i) => (
              <span key={i} title={p.week_frozen[i] ? 'Covered by a freeze' : undefined}
                className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold ${d ? 'bg-streak text-[#2A1400]' : p.week_frozen[i] ? 'bg-[#1C2550] text-blue' : 'bg-raised text-faint'}`}>
                {p.week_frozen[i] ? <Icon name="snow" size={12} /> : DAYS[i]}</span>
            ))}</span>
            <span className="text-sm text-muted">{p.week_done} of {p.week_target} goal days this week</span>
          </span>
          {p.freezes > 0 && <span className="inline-flex items-center gap-1.5 text-sm text-muted" title="A freeze covers one missed day. You earn one for every week with 5 goal days.">
            <span className="text-blue"><Icon name="snow" size={16} /></span>{p.freezes} freeze{p.freezes > 1 ? 's' : ''}</span>}
        </Panel>
      )}

      <section aria-labelledby="path" className="flex flex-col gap-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="path" className="m-0 font-display text-2xl font-bold">{allWorlds ? 'Your path' : `World ${lvl.n}: ${lvl.name}`}</h2>
          <button type="button" onClick={() => setAllWorlds(!allWorlds)} className="text-sm font-semibold text-gold underline-offset-4 hover:underline">
            {allWorlds ? 'Only this world' : `All ${c.levels.length} worlds`}</button>
        </div>
        {c.levels.filter(l => allWorlds || l.n === lvl.n).map(l => (
          <div key={l.n} className="flex flex-col gap-4 rounded-3xl border border-[#23284D] bg-section p-6">
            <div className="flex flex-wrap items-center gap-4">
              <span className="grid h-11 w-11 place-items-center rounded-[14px] font-display text-xl font-extrabold text-ground" style={{ background: l.colour }}>{l.n}</span>
              <div><Eyebrow>World {l.n}</Eyebrow><div className="font-display text-2xl font-bold">{l.name}</div></div>
              <span className="ml-auto text-sm text-muted">{l.subtitle}</span>
            </div>
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))' }}>
              {l.units.map(u => <UnitTile key={u.id} u={u} current={u.id === c.next_unit} prev={units[units.indexOf(u) - 1]?.id} />)}
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}

function UnitTile({ u, current, prev }: { u: CourseUnit; current: boolean; prev?: string }) {
  const inner = (
    <>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${current ? 'pulse bg-gold text-gold-ink' : u.unlocked ? 'bg-raised text-gold' : 'bg-[#1B1F40] text-faint'}`}>
        {u.unlocked ? (u.status ? <Icon name="check" width={3} /> : <Icon name="play" fill="currentColor" stroke="none" size={16} />) : <Icon name="lock" size={17} />}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 flex-col"><span className={`text-[15px] font-semibold ${u.unlocked ? '' : 'text-ink-2'}`}>{u.id} · {u.title}</span><span className="truncate text-xs text-muted">{u.hint}</span></span>
        <span className="truncate text-[13px] text-faint">{u.available ? (u.unlocked ? <StatusTag status={u.status} /> : `Pass ${prev ?? 'the unit before'} to open`) : 'Coming soon'}{' '}</span>
      </span>
    </>
  )
  const cls = `flex items-center gap-3.5 rounded-2xl border px-4 py-3.5 ${current ? 'border-gold bg-raised shadow-[0_0_0_4px_rgba(255,201,60,0.12)]' : 'border-[#23284D] bg-[#151935]'}`
  return u.available && u.unlocked
    ? <Link to={`/unit/${u.id}`} className={`${cls} lift text-ink no-underline`}>{inner}</Link>
    : <div className={cls} title={u.available ? `Pass Unit ${prev ?? 'before'} (40 of 50 in its exam) to open this one` : 'Coming soon'}>{inner}</div>
}
