/**
 * 하루 동선 만들기: 출발점(전날 숙소) → 일정 장소들 → 도착점(그날 숙소).
 * 구간마다 이동 수단(걷기·차·대중교통)과 이름표를 붙인다.
 * 지도 화면과 경로 미리 계산 스크립트(tools/build-routes.ts)가 함께 쓴다.
 */
import type { Day, TripEvent } from '../types'

export type Mode = 'walk' | 'car' | 'transit'
export type View = 'owner' | 'group'

export interface Stop {
  key: string
  kind: 'start' | 'stop' | 'end'
  title: string
  lat: number
  lng: number
  event?: TripEvent
}

export interface Segment {
  key: string
  from: Stop
  to: Stop
  mode: Mode
  label?: string
}

/** 두 지점 사이 거리(km) */
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180
  const dLat = (b.lat - a.lat) * r
  const dLng = (b.lng - a.lng) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

const NEAR = 0.25 // km: 이보다 가까우면 같은 자리로 본다
const WALK_MAX = 1.8 // km: 이동 정보가 없을 때 이보다 가까우면 걷기

const modeOf = (by: string): Mode => (/렌터카|드라이브|자동차/.test(by) ? 'car' : /도보|걸어/.test(by) ? 'walk' : 'transit')
/** '…출발'처럼 그 장소에서 떠나는 일정이면 이동 정보는 다음 구간 것 */
const departs = (e: TripEvent) => /출발/.test(e.title) && !/→/.test(e.title)

export const segKey = (mode: Mode, a: Stop, b: Stop) =>
  `${mode}:${a.lng.toFixed(5)},${a.lat.toFixed(5)};${b.lng.toFixed(5)},${b.lat.toFixed(5)}`

export function buildRoute(day: Day, prev: Day | undefined, view: View, groupFromDay: number) {
  const stops: Stop[] = []
  const segments: Segment[] = []
  let pending: TripEvent['move'] | undefined

  const link = (to: Stop, move?: TripEvent['move']) => {
    const from = stops[stops.length - 1]
    stops.push(to)
    if (!from) return
    const mode: Mode = move?.by ? modeOf(move.by) : km(from, to) < WALK_MAX ? 'walk' : 'transit'
    const label = move?.by ? [move.by, move.duration].filter(Boolean).join(' · ') : undefined
    segments.push({ key: segKey(mode, from, to), from, to, mode, label })
  }

  // 출발점: 전날 숙소. 일행이 처음 합류하는 날은 공항에서 오므로 없음
  const startStay = prev?.stay && !(view === 'group' && day.day === groupFromDay) ? prev.stay : undefined
  if (startStay) stops.push({ key: 'start', kind: 'start', title: startStay.name, lat: startStay.lat, lng: startStay.lng })

  // 본인 화면에서는 일행만의 일정(공항 도착 등)을 동선에서 뺀다
  const events = day.events.filter((e) => (view === 'owner' ? e.who !== 'group' : true))
  for (const e of events) {
    const p = e.place
    if (p?.lat == null || p.lng == null) {
      if (e.move?.by) pending = e.move
      continue
    }
    const last = stops[stops.length - 1]
    const here = { lat: p.lat, lng: p.lng }
    if (last && km(last, here) < NEAR && last.kind !== 'start') {
      if (e.move?.by) pending = e.move // 같은 자리에서 타는 셔틀·버스 등은 다음 구간 수단
      continue
    }
    if (last?.kind === 'start' && km(last, here) < NEAR) stops.pop() // 숙소에서 바로 시작
    const arriving = e.move?.by && !departs(e) ? e.move : pending
    pending = undefined
    link({ key: e.id, kind: 'stop', title: e.title, lat: p.lat, lng: p.lng, event: e }, arriving)
    // 떠나는 일정이거나, 그날 첫 장소라 들어오는 구간이 없으면 이동 정보는 다음 구간 것
    if (e.move?.by && (departs(e) || stops.length === 1)) pending = e.move
  }

  // 도착점: 그날 숙소
  const last = stops[stops.length - 1]
  if (day.stay && last && km(last, day.stay) >= NEAR) {
    link({ key: 'end', kind: 'end', title: day.stay.name, lat: day.stay.lat, lng: day.stay.lng }, pending)
  }
  return { stops, segments }
}

/** 대중교통처럼 실제 선로를 모를 때: 살짝 휜 곡선 */
export function curve(a: Stop, b: Stop, n = 24): [number, number][] {
  const dx = b.lng - a.lng
  const dy = b.lat - a.lat
  const cx = (a.lng + b.lng) / 2 - dy * 0.18
  const cy = (a.lat + b.lat) / 2 + dx * 0.18
  const out: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    out.push([u * u * a.lng + 2 * u * t * cx + t * t * b.lng, u * u * a.lat + 2 * u * t * cy + t * t * b.lat])
  }
  return out
}

/** 무료 OpenStreetMap 경로 서버(FOSSGIS) */
export function osrmUrl(s: Segment) {
  const profile = s.mode === 'car' ? 'car' : 'foot'
  return `https://routing.openstreetmap.de/routed-${profile}/route/v1/${profile === 'car' ? 'driving' : 'foot'}/${s.from.lng},${s.from.lat};${s.to.lng},${s.to.lat}?overview=simplified&geometries=geojson`
}
