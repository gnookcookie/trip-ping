/**
 * 여행 저장소: 일정 + 정산 + 도착 + 체크리스트.
 * 구글 시트(Apps Script 웹 앱 주소)를 연결하면 시트에, 아니면 이 폰에만 저장한다.
 * 연결 주소는 이 폰에 기억하고, 공유 링크(?s=배포ID)로도 받는다.
 */
import type { AiItem, AiTrip } from './aiTrip'

export interface Expense {
  id: string
  title: string
  amount: number
  payer: string // 이름
  participants: string[] // 이름
  at: string // ISO
  /** 사람별 금액을 직접 정한 경우: { 이름: 금액 } */
  shares?: Record<string, number>
}
export interface Arrival {
  member: string
  at: string
}
export interface Check {
  member: string
  item: string
  at: string
}
export type SavedItem = AiItem & { id?: string; lat?: number; lng?: number }
export interface Ledger {
  trip: AiTrip | null
  expenses: Expense[]
  arrivals: Arrival[]
  checks?: Check[]
}

const URL_KEY = 'tp.url'
const CACHE = 'tp.cache' // 시트에서 마지막으로 받은 내용 (오프라인용)
const LOCAL = 'tp.local' // 시트 없이 이 폰에만 저장할 때
const EMPTY: Ledger = { trip: null, expenses: [], arrivals: [], checks: [] }

const ls = {
  get<T>(k: string): T | null {
    try {
      const v = localStorage.getItem(k)
      return v ? (JSON.parse(v) as T) : null
    } catch {
      return null
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    } catch {
      /* 저장 공간이 없으면 화면에만 */
    }
  },
}

/** 공유 링크 ?s=배포ID 로 들어오면 그 시트를 이 폰에 연결 */
;(() => {
  const s = new URLSearchParams(location.search).get('s')
  if (s && /^[\w-]{20,}$/.test(s)) {
    try {
      localStorage.setItem(URL_KEY, `https://script.google.com/macros/s/${s}/exec`)
    } catch {
      /* 무시 */
    }
  }
})()

export function getUrl(): string {
  try {
    return localStorage.getItem(URL_KEY) || ''
  } catch {
    return ''
  }
}
export function setUrl(url: string) {
  try {
    if (url) localStorage.setItem(URL_KEY, url.trim())
    else localStorage.removeItem(URL_KEY)
  } catch {
    /* 무시 */
  }
}
/** 일행에게 보낼 링크 */
export function shareLink() {
  const id = getUrl().match(/\/s\/([\w-]+)\/exec/)?.[1]
  return id ? `${location.origin}${location.pathname}?s=${id}` : ''
}
export const isShared = () => !!getUrl()
export const localChecks = (): Check[] => []

// 저장소가 바뀌면 화면들에 알린다
const listeners = new Set<(l: Ledger) => void>()
export const subscribe = (f: (l: Ledger) => void) => {
  listeners.add(f)
  return () => listeners.delete(f)
}
const emit = (l: Ledger) => listeners.forEach((f) => f(l))

export function cachedLedger(): Ledger {
  return (isShared() ? ls.get<Ledger>(CACHE) : ls.get<Ledger>(LOCAL)) ?? EMPTY
}

export async function loadLedger(): Promise<Ledger> {
  const url = getUrl()
  if (!url) return cachedLedger()
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok) throw new Error(`시트 응답 ${res.status}`)
  const data = (await res.json()) as Ledger & { error?: string }
  if (data.error) throw new Error(data.error)
  ls.set(CACHE, data)
  emit(data)
  return data
}

type Action =
  | { action: 'saveTrip'; trip: AiTrip }
  | { action: 'upsertItem'; item: SavedItem & { date: string } }
  | { action: 'deleteItem'; id: string }
  | { action: 'addExpense'; expense: Expense }
  | { action: 'deleteExpense'; id: string }
  | { action: 'arrive'; member: string; at: string }
  | { action: 'unarrive'; member: string }
  | { action: 'check'; member: string; item: string; at: string }
  | { action: 'uncheck'; member: string; item: string }

const rid = () => Math.random().toString(36).slice(2, 10)

/** 시트 없이 이 폰에서만 쓸 때: 시트와 똑같이 처리 */
function applyLocal(l: Ledger, b: Action): Ledger {
  const x: Ledger = JSON.parse(JSON.stringify(l))
  x.checks ??= []
  switch (b.action) {
    case 'saveTrip':
      x.trip = { ...b.trip, days: b.trip.days.map((d) => ({ ...d, items: d.items.map((it) => ({ ...it, id: (it as SavedItem).id ?? rid() })) })) }
      break
    case 'upsertItem': {
      if (!x.trip) break
      const { date, ...item } = b.item
      for (const d of x.trip.days) d.items = d.items.filter((it) => (it as SavedItem).id !== item.id)
      const day = x.trip.days.find((d) => d.date === date)
      if (day) {
        day.items.push({ ...item, id: item.id ?? rid() } as SavedItem)
        day.items.sort((p, q) => (p.time ?? '99').localeCompare(q.time ?? '99'))
      }
      break
    }
    case 'deleteItem':
      if (x.trip) for (const d of x.trip.days) d.items = d.items.filter((it) => (it as SavedItem).id !== b.id)
      break
    case 'addExpense':
      x.expenses.push(b.expense)
      break
    case 'deleteExpense':
      x.expenses = x.expenses.filter((e) => e.id !== b.id)
      break
    case 'arrive':
      x.arrivals = [...x.arrivals.filter((a) => a.member !== b.member), { member: b.member, at: b.at }]
      break
    case 'unarrive':
      x.arrivals = x.arrivals.filter((a) => a.member !== b.member)
      break
    case 'check':
    case 'uncheck':
      x.checks = x.checks.filter((c) => !(c.member === b.member && c.item === b.item))
      if (b.action === 'check') x.checks.push({ member: b.member, item: b.item, at: b.at })
      break
  }
  return x
}

async function send(body: Action): Promise<Ledger> {
  const url = getUrl()
  if (!url) {
    const next = applyLocal(cachedLedger(), body)
    ls.set(LOCAL, next)
    emit(next)
    return next
  }
  // text/plain 으로 보내야 Apps Script가 사전 요청(CORS) 없이 받는다
  const res = await fetch(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' })
  if (!res.ok) throw new Error(`시트 응답 ${res.status}`)
  const data = (await res.json()) as Ledger & { error?: string }
  if (data.error) throw new Error(data.error)
  ls.set(CACHE, data)
  emit(data)
  return data
}

export const saveTrip = (trip: AiTrip) => send({ action: 'saveTrip', trip })
export const upsertItem = (item: SavedItem & { date: string }) => send({ action: 'upsertItem', item })
export const deleteItem = (id: string) => send({ action: 'deleteItem', id })
export const addExpense = (expense: Expense) => send({ action: 'addExpense', expense })
export const deleteExpense = (id: string) => send({ action: 'deleteExpense', id })
export const arrive = (member: string) => send({ action: 'arrive', member, at: new Date().toISOString() })
export const unarrive = (member: string) => send({ action: 'unarrive', member })
export const setCheck = (member: string, item: string, done: boolean) =>
  send(done ? { action: 'check', member, item, at: new Date().toISOString() } : { action: 'uncheck', member, item })

/** 연결하려는 시트 주소가 맞는지 확인 */
export async function testUrl(url: string): Promise<'ok' | 'empty' | string> {
  try {
    const res = await fetch(url.trim(), { redirect: 'follow' })
    const data = await res.json()
    if (data.error) return data.error
    if (!('expenses' in data)) return '여행 앱용 시트가 아니에요'
    return data.trip ? 'ok' : 'empty'
  } catch {
    return '주소를 열 수 없어요. 배포할 때 액세스를 "모든 사용자"로 했는지 확인해 주세요'
  }
}

/** 각자 낸 돈 - 각자 몫. +면 받을 돈, -면 보낼 돈 */
export function balances(expenses: Expense[], memberIds: string[]) {
  const b: Record<string, number> = Object.fromEntries(memberIds.map((m) => [m, 0]))
  for (const e of expenses) {
    if (e.payer in b) b[e.payer] += e.amount
    if (e.shares) {
      for (const [m, v] of Object.entries(e.shares)) if (m in b) b[m] -= v
      continue
    }
    const ps = e.participants.filter((p) => p in b)
    if (!ps.length) continue
    for (const p of ps) b[p] -= e.amount / ps.length
  }
  return b
}

/** 송금 횟수가 적게 나오도록 큰 금액끼리 맞춘다 */
export function settle(bal: Record<string, number>) {
  const cred = Object.entries(bal).filter(([, v]) => v > 0.5).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v)
  const debt = Object.entries(bal).filter(([, v]) => v < -0.5).map(([k, v]) => ({ k, v: -v })).sort((a, b) => b.v - a.v)
  const out: { from: string; to: string; amount: number }[] = []
  let i = 0
  let j = 0
  while (i < debt.length && j < cred.length) {
    const x = Math.min(debt[i].v, cred[j].v)
    const amt = Math.round(x)
    if (amt > 0) out.push({ from: debt[i].k, to: cred[j].k, amount: amt })
    debt[i].v -= x
    cred[j].v -= x
    if (debt[i].v < 0.5) i++
    if (cred[j].v < 0.5) j++
  }
  return out
}

export const yen = (n: number) => `¥${Math.round(n).toLocaleString('ko-KR')}`
