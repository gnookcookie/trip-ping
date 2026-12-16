/**
 * 저장소: 모두 이 폰 안에만 있다 (서버 없음).
 * - 여행 일정: AI 형식 그대로. 공유 링크로 일행에게 전달
 * - 내 체크리스트, 내 지출 기록: 이 폰에만
 */
import type { AiItem, AiTrip } from './aiTrip'

export interface SharedTrip extends AiTrip {
  /** 마지막으로 고친 시각 (공유 링크끼리 어느 쪽이 최신인지 비교) */
  updatedAt?: string
}
export interface Spend {
  id: string
  date: string // 여행 날짜 YYYY-MM-DD
  title: string
  amount: number
  at: string
}

const K = { trip: 'tp.trip', checks: 'tp.checks', spends: 'tp.spends' }

function get<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
function put(k: string, v: unknown) {
  try {
    if (v == null) localStorage.removeItem(k)
    else localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* 저장 공간이 없으면 화면에만 */
  }
}

const listeners = new Set<() => void>()
export const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}
const emit = () => listeners.forEach((f) => f())

const rid = () => Math.random().toString(36).slice(2, 10)

export const getTrip = () => get<SharedTrip | null>(K.trip, null)
export function saveTrip(t: AiTrip & { updatedAt?: string }) {
  const trip: SharedTrip = {
    ...t,
    updatedAt: t.updatedAt ?? new Date().toISOString(),
    days: t.days.map((d) => ({ ...d, items: d.items.map((it) => ({ ...it, id: it.id ?? rid() })) })),
  }
  put(K.trip, trip)
  emit()
  return trip
}
/** 일정 하나 고치거나 추가 (id가 같으면 고치기). 날짜가 바뀌면 그날로 옮긴다 */
export function upsertItem(date: string, item: AiItem) {
  const t = getTrip()
  if (!t) return
  const it = { ...item, id: item.id ?? rid() }
  for (const d of t.days) d.items = d.items.filter((x) => x.id !== it.id)
  const day = t.days.find((d) => d.date === date)
  if (!day) return
  day.items.push(it)
  day.items.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))
  put(K.trip, { ...t, updatedAt: new Date().toISOString() })
  emit()
}
export function deleteItem(id: string) {
  const t = getTrip()
  if (!t) return
  for (const d of t.days) d.items = d.items.filter((x) => x.id !== id)
  put(K.trip, { ...t, updatedAt: new Date().toISOString() })
  emit()
}
/** 일정 하나 찾기: [날짜, 일정] */
export function findItem(id: string): [string, AiItem] | null {
  for (const d of getTrip()?.days ?? []) {
    const it = d.items.find((x) => x.id === id)
    if (it) return [d.date, it]
  }
  return null
}

export function clearTrip() {
  put(K.trip, null)
  put(K.checks, null)
  put(K.spends, null)
  emit()
}

export const getChecks = () => get<string[]>(K.checks, [])
export function setCheck(item: string, done: boolean) {
  const s = new Set(getChecks())
  if (done) s.add(item)
  else s.delete(item)
  put(K.checks, [...s])
  emit()
}

export const getSpends = () => get<Spend[]>(K.spends, [])
export function addSpend(s: Omit<Spend, 'id' | 'at'>) {
  put(K.spends, [...getSpends(), { ...s, id: rid(), at: new Date().toISOString() }])
  emit()
}
export function deleteSpend(id: string) {
  put(K.spends, getSpends().filter((s) => s.id !== id))
  emit()
}
