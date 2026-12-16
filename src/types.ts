export type Kind = '식사' | '관광' | '이동' | '쇼핑' | '온천' | '숙소'
export type Mode = '함께' | '분산' | '자유'
export type Segment = '단독' | '합류' | '단체' | '단체·분산' | '개별 귀국'

export interface Place {
  name: string
  /** 구글 지도 검색·길찾기에 쓰는 현지 이름 */
  ja?: string
  /** 좌표가 있으면 동선 지도에 핀이 찍힌다 */
  lat?: number
  lng?: number
  /** true면 좌표가 대략값 */
  approx?: boolean
  /** 구글 장소 ID: 있으면 검색 목록 없이 그 장소가 바로 열림 */
  pid?: string
  /** 특정 가게가 아닌 항목: 주변 검색으로 열기 */
  near?: boolean
}

/** 후보 가게·장소 */
export interface Option {
  name: string
  ja?: string
  note?: string
  pid?: string
  near?: boolean
}

export interface TripEvent {
  id: string
  /** 'HH:MM' (없으면 slot만 있는 느슨한 일정) */
  start?: string
  end?: string
  /** '아침', '야식'처럼 정확한 시각이 없는 시간대 */
  slot?: string
  title: string
  kind: Kind
  mode: Mode
  meetup?: boolean
  /** 'owner'면 본인 화면에만, 'group'이면 일행 일정(본인 화면에선 '일행' 표시) */
  who?: 'owner' | 'group'
  place?: Place
  options?: Option[]
  move?: { by: string; duration?: string }
  /** 1인 예상 비용 (여행 통화 기준) */
  cost?: number
  /** 일부 인원만 하는 일정이면 그 사람들 이름 (없으면 전체) */
  people?: string[]
  /** 예약해 둔 일정 */
  reserved?: boolean
  info?: {
    summary?: string
    highlights?: string[]
    tips?: string[]
    hours?: string
  }
}

export interface Day {
  day: number
  /** 화면에 보이는 일차 (일행 화면은 합류일이 1일차) */
  label?: number
  /** 이날 1인 예산 */
  budget?: number
  date: string // 'YYYY-MM-DD'
  weekday: string
  segment: Segment
  title: string
  base: string
  /** 날짜 대표 사진으로 쓸 일정 ID */
  cover?: string
  /** 그날 밤 묵는 곳: 지도 동선의 도착점, 다음 날의 출발점 */
  stay?: { name: string; lat: number; lng: number }
  events: TripEvent[]
}

export interface Member {
  id: string
  name: string
}

export interface Trip {
  title: string
  /** 이 일차부터 일행 화면에 보인다 */
  groupFromDay: number
  members: Member[]
  days: Day[]
  /** 'JPY' | 'USD' | 'KRW' … */
  currency?: string
  /** 시간에 묶이지 않은 '가고 싶은 곳' */
  wishlist?: { category: string; name: string; local?: string; note?: string }[]
  /** 지도 검색에 덧붙일 도시 이름 (예: '후쿠오카') */
  city?: string
}

export interface Hotel {
  dates: string
  nights: string
  name: string
  ja?: string
  area: string
  fromDay: number
  note?: string
  pid?: string
  candidates?: { name: string; ja?: string; note?: string; pid?: string }[]
}

export interface Transport {
  day: number
  title: string
  detail: string
  tips?: string[]
}

export interface Info {
  hotels: Hotel[]
  transports: Transport[]
  rentcar: { period: string; checklist: string[]; tips: string[] }
  taxRefund: string[]
  links: { label: string; url: string; note?: string }[]
}

export interface Flight {
  member: string
  dir: 'out' | 'back'
  date: string
  airline?: string
  code?: string
  from: string
  to: string
  dep?: string
  arr?: string
  /** 시각을 모를 때 '오전'·'오후' */
  slot?: string
  /** e티켓으로 확인했으면 true */
  confirmed: boolean
}
