import type { Day, TripEvent } from '../types'

/** 폰 시계 기준의 '지금'(현지에 가면 폰이 현지 시간으로 바뀐다). ?now=2027-01-26T10:40 으로 미리보기 가능 */
export interface Now {
  date: string // YYYY-MM-DD
  minutes: number // 0~1439
  ms: number
}

export function getNow(): Now {
  const param = new URLSearchParams(location.search).get('now')
  if (param && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(param)) {
    const [d, t] = param.split('T')
    return { date: d, minutes: toMin(t), ms: Date.parse(param + ':00') }
  }
  const ms = Date.now()
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(ms))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  const hour = get('hour') === '24' ? '00' : get('hour')
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: toMin(`${hour}:${get('minute')}`), ms }
}

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export const fmt = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** 끝 시각이 없으면 45분짜리로 본다 */
export const endOf = (e: TripEvent) => (e.end ? toMin(e.end) : e.start ? toMin(e.start) + 45 : 0)

export function daysUntil(now: Now, date: string) {
  const a = Date.parse(now.date + 'T00:00:00+09:00')
  const b = Date.parse(date + 'T00:00:00+09:00')
  return Math.round((b - a) / 86400000)
}

export interface DayStatus {
  isToday: boolean
  current?: TripEvent
  next?: TripEvent
  nextMeetup?: TripEvent
}

export function statusOf(day: Day, now: Now): DayStatus {
  const isToday = day.date === now.date
  const timed = day.events.filter((e) => e.start)
  if (!isToday) {
    return { isToday, next: timed[0], nextMeetup: timed.find((e) => e.meetup) }
  }
  const current = timed.find((e) => toMin(e.start!) <= now.minutes && now.minutes < endOf(e))
  const next = timed.find((e) => toMin(e.start!) > now.minutes)
  const nextMeetup = current?.meetup ? current : timed.find((e) => e.meetup && toMin(e.start!) > now.minutes)
  return { isToday, current, next, nextMeetup }
}
