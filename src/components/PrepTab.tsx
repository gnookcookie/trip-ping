import { useEffect, useState, type ReactNode } from 'react'
import type { Day } from '../types'
import items from '../data/checklist.json'
import { addSpend, deleteSpend, getChecks, getSpends, setCheck, subscribe } from '../lib/store'
import { money } from '../lib/aiTrip'
import { copyText, shareText } from '../lib/copy'

interface Item {
  id: string
  title: string
  note?: string
  optional?: boolean
}
const ITEMS = items as Item[]
const REQUIRED = ITEMS.filter((i) => !i.optional)
const MEMO_KEY = 'tp.memo'

/** 준비 탭: 내 체크리스트, 도착 알림, 내 지출 기록, 내 메모 (모두 이 폰에만) */
export function PrepTab({ title, city, currency, days, today, toast }: { title: string; city?: string; currency: string; days: Day[]; today: string; toast: (m: string) => void }) {
  const [, tick] = useState(0)
  useEffect(() => subscribe(() => tick((n) => n + 1)), [])
  const checks = new Set(getChecks())
  const done = REQUIRED.filter((i) => checks.has(i.id)).length
  const before = !days[0] || today < days[0].date
  const inTrip = days.some((d) => d.date === today)

  const arrived = async () => {
    const r = await shareText(`${city ?? title} 도착했어요! 🛬`)
    toast(r === 'shared' ? '보냈어요' : r === 'copied' ? '문구를 복사했어요. 단톡방에 붙여 넣으세요' : '보내지 못했어요')
  }

  return (
    <div className="screen">
      <h1 className="tab-title">준비</h1>

      {(inTrip || !before) && (
        <button className="btn big accent arrive" onClick={arrived}>🛬 도착했어요 · 단톡방에 알리기</button>
      )}

      <Fold title="출발 전 체크리스트" sum={`${done}/${REQUIRED.length} 완료`} open={before}>
        <ul className="chk-list">
          {ITEMS.map((i) => {
            const on = checks.has(i.id)
            return (
              <li key={i.id} className={on ? 'on' : ''}>
                <button className="chk-box" aria-pressed={on} onClick={() => setCheck(i.id, !on)}>
                  <span className="chk-mark" aria-hidden="true">{on ? '✓' : ''}</span>
                  <span className="chk-text">
                    <strong>{i.title}{i.optional && <em> 선택</em>}</strong>
                    {i.note && <span>{i.note}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </Fold>

      <Spends currency={currency} days={days} today={today} />
      <Memo toast={toast} title={title} />
    </div>
  )
}

function Spends({ currency, days, today }: { currency: string; days: Day[]; today: string }) {
  const spends = getSpends()
  const [date, setDate] = useState(days.find((d) => d.date === today)?.date ?? days[0]?.date ?? today)
  const [t, setT] = useState('')
  const [amt, setAmt] = useState('')
  const total = spends.reduce((a, s) => a + s.amount, 0)
  const dayTotal = spends.filter((s) => s.date === date).reduce((a, s) => a + s.amount, 0)
  const budget = days.find((d) => d.date === date)?.budget
  const n = Number(amt.replace(/[^\d.]/g, ''))
  const add = () => {
    if (!t.trim() || !n) return
    addSpend({ date, title: t.trim(), amount: n })
    setT('')
    setAmt('')
  }
  return (
    <Fold title="내 지출 기록" sum={spends.length ? `총 ${money(total, currency)} · ${spends.length}건` : '이 폰에만 저장 · 정산은 카카오페이로'}>
      <div className="spend-days">
        {days.map((d, i) => (
          <button key={d.date} className={d.date === date ? 'on' : ''} onClick={() => setDate(d.date)}>
            <b>{i + 1}</b>
          </button>
        ))}
      </div>
      <div className="spend-sum">
        <span>{days.findIndex((d) => d.date === date) + 1}일차 지출</span>
        <strong>{money(dayTotal, currency)}</strong>
        {budget ? <span className={dayTotal > budget ? 'over' : ''}>예산 {money(budget, currency)}</span> : null}
      </div>
      <div className="spend-add">
        <input className="field" value={t} onChange={(e) => setT(e.target.value)} placeholder="어디에" />
        <input className="field num" value={amt} onChange={(e) => setAmt(e.target.value)} inputMode="decimal" placeholder={currency} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn dark" onClick={add} disabled={!t.trim() || !n}>추가</button>
      </div>
      <ul className="spend-list">
        {spends.filter((s) => s.date === date).map((s) => (
          <li key={s.id}>
            <span>{s.title}</span>
            <b>{money(s.amount, currency)}</b>
            <button className="x" aria-label={`${s.title} 지우기`} onClick={() => deleteSpend(s.id)}>×</button>
          </li>
        ))}
      </ul>
    </Fold>
  )
}

function Fold({ title, sum, open, children }: { title: string; sum?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="sec fold" open={open}>
      <summary>
        <h2>{title}</h2>
        {sum && <span className="fold-sum">{sum}</span>}
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}

function Memo({ toast, title }: { toast: (m: string) => void; title: string }) {
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(MEMO_KEY) ?? ''
    } catch {
      return ''
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(MEMO_KEY, text)
    } catch {
      /* 화면엔 남음 */
    }
  }, [text])
  const backup = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    a.download = `${title}-메모.txt`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  return (
    <Fold title="내 메모 · 예약번호" sum={text.trim() ? `${text.trim().split('\n').length}줄` : '비어 있음'}>
      <textarea className="memo" value={text} onChange={(e) => setText(e.target.value)} placeholder={'예) 숙소 예약번호, 체크인 비밀번호, 렌터카 예약번호'} rows={6} />
      <div className="btn-row">
        <button className="btn small" onClick={async () => toast((await copyText(text)) ? '메모 복사했어요' : '복사하지 못했어요')}>전체 복사</button>
        <button className="btn small" onClick={backup}>백업 파일 저장</button>
      </div>
    </Fold>
  )
}
