/**
 * AI가 만들어 주는 '공용 여행 형식'(구글 시트에 저장되는 형식)을 앱 내부 형식으로 바꾼다.
 * 형식 설명은 docs/AI_PROMPT.md 와 같아야 한다.
 */
import type { Day, Kind, Trip, TripEvent } from '../types'

export interface AiItem {
  id?: string
  lat?: number
  lng?: number
  time?: string // 'HH:MM-HH:MM' | 'HH:MM' | '' (시간 미정)
  title: string
  type?: string // 식사 | 관광 | 쇼핑 | 온천 | 숙소 | 이동 | 기타
  place?: string // 한국어 이름
  local?: string // 현지어 이름(지도 검색용)
  by?: string // 이동 수단
  cost?: number // 1인 예상 비용
  note?: string
  who?: string[] // 일부 인원만
  options?: string[] // 후보·대안
  reserved?: boolean
  photo?: string // 사진 링크
}
export interface AiDay {
  date: string
  title?: string
  stay?: string
  budget?: number
  items: AiItem[]
}
export interface AiTrip {
  title: string
  city?: string
  currency?: string
  members: string[]
  days: AiDay[]
  wishlist?: { category: string; name: string; local?: string; note?: string }[]
}

const WD = '일월화수목금토'
const KINDS: Kind[] = ['식사', '관광', '이동', '쇼핑', '온천', '숙소']
const kindOf = (t?: string): Kind => (KINDS.includes(t as Kind) ? (t as Kind) : t === '카페' || t === '간식' ? '식사' : '관광')
const hhmm = (s: string) => {
  const m = s.match(/(\d{1,2}):(\d{2})/)
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : undefined
}

/** AI 답을 읽기: 코드 상자 표시(```)가 섞여 있거나 여행 여러 개가 배열로 와도 받아 준다 */
export function parseAi(text: string): AiTrip[] {
  const body = text.replace(/```(?:json)?/g, '').trim()
  const data = JSON.parse(body.slice(body.search(/[[{]/)))
  return Array.isArray(data) ? data : [data]
}

export function fromAi(ai: AiTrip): Trip {
  const days: Day[] = ai.days.map((d, di) => {
    const date = new Date(`${d.date}T00:00:00`)
    const events: TripEvent[] = d.items.map((it, i) => {
      const [a, b] = (it.time ?? '').split(/[-~–]/)
      const start = a ? hhmm(a) : undefined
      let end = b ? hhmm(b) : undefined
      if (start && end && end < start && end > '05:00') end = undefined // '23:00~22:50' 같은 오타
      const kind = kindOf(it.type)
      const e: TripEvent = {
        id: it.id ?? `d${di + 1}-${i + 1}`,
        title: it.title,
        kind,
        mode: '함께',
        ...(start ? { start } : { slot: '시간 미정' }),
        ...(end ? { end } : {}),
      }
      if (it.place || it.local || it.lat != null) e.place = { name: it.place ?? it.title, ja: it.local, lat: it.lat, lng: it.lng }
      if (kind === '이동' && it.by) e.move = { by: it.by }
      if (it.cost) e.cost = it.cost
      if (it.who?.length && it.who.length < ai.members.length) e.people = it.who
      if (it.options?.length) e.options = it.options.map((n) => ({ name: n }))
      if (it.reserved) e.reserved = true
      if (it.note) e.info = { summary: it.note }
      return e
    })
    return {
      day: di + 1,
      date: d.date,
      weekday: WD[date.getDay()],
      segment: '단체',
      title: d.title ?? '',
      base: d.stay ?? ai.city ?? '',
      budget: d.budget,
      events,
    }
  })
  return {
    title: ai.title,
    groupFromDay: 1,
    members: ai.members.map((n) => ({ id: n, name: n })),
    days,
    currency: ai.currency ?? 'JPY',
    wishlist: ai.wishlist,
    city: ai.city,
  }
}

const SYMBOL: Record<string, string> = { JPY: '¥', USD: '$', KRW: '₩', EUR: '€', TWD: 'NT$', THB: '฿', VND: '₫' }
export const money = (n: number, cur = 'JPY') => `${SYMBOL[cur] ?? ''}${Math.round(n).toLocaleString('ko-KR')}${SYMBOL[cur] ? '' : ` ${cur}`}`
