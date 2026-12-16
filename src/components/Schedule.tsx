import type { Day, Flight, Member, TripEvent } from '../types'
import { KIND_COLOR } from '../lib/kind'
import { daysUntil, endOf, fmt, statusOf, toMin, type Now } from '../lib/time'
import { IconFlag } from './Icons'
import { hideBroken, photoFor } from '../lib/photos'
import { money } from '../lib/aiTrip'

const PX_PER_HOUR = 60
const MIN_BLOCK = 44
const MOVE_H = 30

interface Props {
  currency?: string
  days: Day[]
  day: Day
  now: Now
  view: 'owner' | 'group'
  flights: Flight[]
  members: Member[]
  me: string | null
  onPickDay: (d: number) => void
  onOpen: (e: TripEvent) => void
  onAdd?: () => void
}

export function Schedule({ currency = 'JPY', days, day, now, view, flights, members, me, onPickDay, onOpen, onAdd }: Props) {
  const st = statusOf(day, now)
  const dday = daysUntil(now, days[0].date)
  const loose = day.events.filter((e) => !e.start)
  const timed = day.events.filter((e) => e.start)
  const cover = photoFor(`day-${day.day}`)
  const spend = day.events.reduce((a, e) => a + (e.cost ?? 0), 0)

  return (
    <div className="screen">
      <header className="sch-head">
        <div className="sch-daynum">
          <span className="sch-num">{day.label ?? day.day}</span>
          <span className="sch-unit">일차</span>
        </div>
        <div className="sch-meta">
          <strong>{Number(day.date.slice(5, 7))}월 {Number(day.date.slice(8))}일 {day.weekday}요일</strong>
          <span>{day.title}</span>
        </div>
      </header>

      <nav className="daytabs" aria-label="날짜 선택">
        {days.map((d) => (
          <button
            key={d.day}
            className={d.day === day.day ? 'on' : ''}
            onClick={() => onPickDay(d.day)}
            aria-pressed={d.day === day.day}
          >
            <b>{d.label ?? d.day}</b>
            <small>{Number(d.date.slice(5, 7))}/{Number(d.date.slice(8))}</small>
          </button>
        ))}
      </nav>

      {cover && (
        <figure className="cover">
          <img src={cover.src} alt={`${day.label ?? day.day}일차 ${day.title}`} referrerPolicy="no-referrer" onError={hideBroken} />
        </figure>
      )}

      <section className="bento">
        <div className="tile tile-now">
          {st.current ? (
            <>
              <span className="tile-label">지금</span>
              <strong>{st.current.title}</strong>
              <span>{st.current.end}까지</span>
            </>
          ) : st.isToday && st.next ? (
            <>
              <span className="tile-label">다음 일정 · {st.next.start}</span>
              <strong>{st.next.title}</strong>
              <span>{Math.max(0, toMin(st.next.start!) - now.minutes)}분 뒤</span>
            </>
          ) : dday > 0 ? (
            <>
              <span className="tile-label">여행까지</span>
              <strong className="big">D-{dday}</strong>
              <span>{day.base} 거점</span>
            </>
          ) : (
            <>
              <span className="tile-label">이날 첫 일정</span>
              <strong>{st.next?.title ?? '자유 일정'}</strong>
              <span>{st.next?.start ?? ''}</span>
            </>
          )}
        </div>
        <div className="tile tile-meet">
          <span className="tile-label">오늘 1인 예상 비용</span>
          <strong className="big">{spend ? money(spend, currency) : '–'}</strong>
          <span>{day.budget ? `예산 ${money(day.budget, currency)}${spend > day.budget ? ' · 초과' : ''}` : '예산 미정'}</span>
        </div>
      </section>


      {day.events.length === 0 ? (
        <p className="empty">이날은 아직 일정이 없어요.</p>
      ) : (
        <>
          {loose.length > 0 && (
            <div className="loose">
              {loose.map((e) => (
                <button key={e.id} className="loose-chip" onClick={() => onOpen(e)}>
                  <b>{e.slot}</b> {e.title}
                  {view === 'owner' && e.who === 'group' && <em className="who">일행</em>}
                </button>
              ))}
            </div>
          )}
          <TimeBlocks currency={currency} events={timed} now={st.isToday ? now : undefined} currentId={st.current?.id} onOpen={onOpen} />
        </>
      )}
      {onAdd && <button className="add-item" onClick={onAdd}>＋ 이날 일정 추가</button>}
    </div>
  )
}

function TimeBlocks({ currency, events, now, currentId, onOpen }: { currency: string; events: TripEvent[]; now?: Now; currentId?: string; onOpen: (e: TripEvent) => void }) {
  if (events.length === 0) return null
  const startH = Math.floor(Math.min(...events.map((e) => toMin(e.start!))) / 60)
  const endH = Math.ceil(Math.max(...events.map(endOf)) / 60)
  const y = (min: number) => ((min - startH * 60) / 60) * PX_PER_HOUR
  const height = (endH - startH) * PX_PER_HOUR
  const hours = Array.from({ length: endH - startH + 1 }, (_, i) => startH + i)
  const nowY = now && now.minutes >= startH * 60 && now.minutes <= endH * 60 ? y(now.minutes) : null

  // 실제 시간이 겹치는 일정(예: 하루짜리 투어 안의 점심, 다른 인원의 비행기)은 옆 칸으로 나란히.
  // 끝 시각이 없으면 겹침 판단에는 15분으로 본다
  const span = events.map((e) => ({ e, s: toMin(e.start!), t: e.end ? toMin(e.end) : toMin(e.start!) + 15 }))
  const col = new Map<TripEvent, { c: number; n: number }>()
  let cluster: typeof span = []
  let clusterEnd = -1
  const flush = () => {
    const ends: number[] = []
    const cols = cluster.map((x) => {
      let c = ends.findIndex((end) => end <= x.s)
      if (c < 0) c = ends.length
      ends[c] = x.t
      return c
    })
    cluster.forEach((x, i) => col.set(x.e, { c: cols[i], n: ends.length }))
    cluster = []
  }
  for (const x of span) {
    if (x.s >= clusterEnd && cluster.length) flush()
    cluster.push(x)
    clusterEnd = Math.max(cluster.length === 1 ? x.t : clusterEnd, x.t)
  }
  flush()

  // 짧은 일정도 읽을 수 있게 최소 높이를 주고, 같은 칸에서 겹치면 아래로 살짝 밀어 낸다
  const bottoms = new Map<string, number>()
  let bottom = -Infinity
  const layout = events.map((e) => {
    const isMove = e.kind === '이동'
    const { c, n } = col.get(e)!
    const lane = `${n}:${c}`
    const top = Math.max(y(toMin(e.start!)), (bottoms.get(lane) ?? -Infinity) + (isMove ? 2 : 4), n === 1 ? bottom + (isMove ? 2 : 4) : -Infinity)
    // 이동은 칸이 아니라 얇은 연결선: 시간이 길어도 낮게
    const h = isMove ? MOVE_H : Math.max(y(endOf(e)) - top - 4, MIN_BLOCK)
    bottoms.set(lane, top + h)
    if (n === 1) bottom = top + h
    else bottom = Math.max(bottom, top + h)
    return { e, top, h, c, n }
  })
  const total = Math.max(height, bottom + 8)

  return (
    <section className="tb" style={{ height: total }} aria-label="시간표">
      {hours.map((h) => (
        <div key={h} className="tb-hour" style={{ top: y(h * 60) }}>
          <span>{String(h).padStart(2, '0')}</span>
        </div>
      ))}
      {layout.map(({ e, top, h, c, n }) => {
        const lane = n > 1 ? { left: `calc(6px + (100% - 6px) * ${c} / ${n})`, right: 'auto', width: `calc((100% - 6px) / ${n} - 4px)` } : {}
        if (e.kind === '이동') {
          return (
            <button key={e.id} className={`tb-move ${e.id === currentId ? 'current' : ''}`} style={{ top, height: h, ...lane }} onClick={() => onOpen(e)}>
              <span className="tb-move-time">{e.start}</span>
              <span className="tb-move-text">
                {e.move?.by && <b>{e.move.by}</b>}
                {e.title}
              </span>
              {e.people && <span className="tb-people">{e.people.join('·')}</span>}
            </button>
          )
        }
        const col = KIND_COLOR[e.kind]
        const dashed = e.mode === '자유' && !e.end
        const roomy = h >= 96
        return (
          <button
            key={e.id}
            className={`tb-block ${dashed ? 'dashed' : ''} ${h < 60 ? 'tight' : ''} ${n > 1 ? 'narrow' : ''} ${e.id === currentId ? 'current' : ''}`}
            style={{ top, height: h, background: dashed ? 'transparent' : col.bg, ...lane }}
            onClick={() => onOpen(e)}
          >
            <span className="tb-time" style={{ color: col.ink }}>
              {e.start}{e.end ? ` – ${e.end}` : '~'}
              {e.reserved && <span className="tb-tag">예약</span>}
              {e.people && <span className="tb-tag people">{e.people.join('·')}</span>}
              {e.cost ? <span className="tb-cost">{money(e.cost, currency)}</span> : null}
            </span>
            <strong className="tb-title">{e.title}</strong>
            {roomy && e.options && <span className="tb-sub">후보 {e.options.length}곳 · {e.options.slice(0, 3).map((o) => o.name.replace(/ \(.*\)$/, '')).join(' · ')}</span>}
            {roomy && !e.options && e.info?.summary && <span className="tb-sub">{e.info.summary}</span>}
          </button>
        )
      })}
      {nowY !== null && (
        <div className="tb-now" style={{ top: nowY }} aria-label={`현재 시각 ${fmt(now!.minutes)}`}>
          <span />
        </div>
      )}
    </section>
  )
}
