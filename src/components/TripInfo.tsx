import { useState, type ReactNode } from 'react'
import type { Trip } from '../types'
import { viewUrl, directionsUrl } from '../lib/links'
import { copyText, shareText } from '../lib/copy'
import { clearTrip, getTrip } from '../lib/store'
import { shareUrl } from '../lib/share'
import { IconMap, IconNav } from './Icons'
import { PhotoFill } from './PhotoFill'

/** 정보 탭: 일정 공유·관리, 가고 싶은 곳, 숙소 */
export function TripInfo({ trip, toast, onReimport }: { trip: Trip; toast: (m: string) => void; onReimport: () => void }) {
  const [busy, setBusy] = useState(false)
  const city = trip.city ?? ''
  const wish = trip.wishlist ?? []
  const cats = [...new Set(wish.map((w) => w.category))]
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`
  const updated = getTrip()?.updatedAt

  const stays: { name: string; from: string; to: string; nights: number }[] = []
  for (const d of trip.days) {
    const name = d.base && d.base !== city ? d.base : ''
    if (!name) continue
    const last = stays.at(-1)
    if (last && last.name === name) {
      last.to = d.date
      last.nights++
    } else stays.push({ name, from: d.date, to: d.date, nights: 1 })
  }

  const share = async () => {
    const t = getTrip()
    if (!t) return
    setBusy(true)
    const link = await shareUrl(t)
    setBusy(false)
    const r = await shareText(`${trip.title} 일정이에요. 링크를 열면 일정·지도를 볼 수 있어요.\n${link}`)
    toast(r === 'shared' ? '공유했어요' : r === 'copied' ? '링크를 복사했어요. 단톡방에 붙여 넣으세요' : '공유하지 못했어요')
  }

  return (
    <div className="screen">
      <h1 className="tab-title">정보</h1>

      <section className="sec manage">
        <div className="manage-top">
          <strong>{trip.title}</strong>
          <span className="muted small">
            {md(trip.days[0].date)} ~ {md(trip.days.at(-1)!.date)} · {trip.members.map((m) => m.name).join(', ')}
          </span>
          {updated && <span className="muted small">마지막 수정 {new Date(updated).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>}
        </div>
        <button className="btn dark" onClick={share} disabled={busy}>일행에게 일정 링크 보내기</button>
        <p className="muted small">일정을 고친 뒤에는 링크를 다시 보내 주세요. 일행이 새 링크를 열면 최신 일정으로 바뀌어요.</p>
        <div className="btn-row">
          <button className="btn small" onClick={onReimport}>일정 다시 가져오기</button>
          <button
            className="btn small"
            onClick={() => {
              if (!window.confirm('이 폰에서 여행을 지울까요? 체크리스트·지출 기록도 함께 지워져요.')) return
              clearTrip()
            }}
          >
            이 여행 지우기
          </button>
        </div>
      </section>

      <Fold title="사진 채우기" sum="Gemini · ChatGPT에게 부탁하기">
        <PhotoFill toast={toast} />
      </Fold>

      {wish.length > 0 && (
        <Fold title="가고 싶은 곳" sum={`${wish.length}곳 · ${cats.join(' · ')}`}>
          {cats.map((cat) => (
            <article key={cat} className="card hotel">
              <span className="pill">{cat}</span>
              {wish.filter((w) => w.category === cat).map((w) => (
                <PlaceRow key={w.name} name={w.name} sub={w.local ?? w.note} q={w.local ?? `${w.name} ${city}`.trim()} toast={toast} />
              ))}
            </article>
          ))}
        </Fold>
      )}

      {stays.length > 0 && (
        <Fold title="숙소" sum={`${stays.length}곳`}>
          {stays.map((s) => (
            <article key={s.from} className="card hotel">
              <span className="pill">{md(s.from)}{s.nights > 1 ? ` ~ ${md(s.to)}` : ''} · {s.nights}박</span>
              <PlaceRow name={s.name} q={`${s.name} ${city}`.trim()} toast={toast} />
            </article>
          ))}
        </Fold>
      )}
    </div>
  )
}

function PlaceRow({ name, sub, q, toast }: { name: string; sub?: string; q: string; toast: (m: string) => void }) {
  const target = { name, ja: q }
  return (
    <div className="prow">
      <div className="prow-text">
        <strong>{name}</strong>
        {sub && <span className="ja">{sub}</span>}
      </div>
      <div className="prow-btns">
        <button onClick={() => copyText(q).then(() => toast('이름을 복사했어요'))} aria-label="이름 복사">복사</button>
        <a href={viewUrl(target)} target="_blank" rel="noreferrer" aria-label="지도에서 보기"><IconMap /></a>
        <a className="dark" href={directionsUrl(target)} target="_blank" rel="noreferrer" aria-label="길찾기"><IconNav /></a>
      </div>
    </div>
  )
}

function Fold({ title, sum, children }: { title: string; sum?: string; children: ReactNode }) {
  return (
    <details className="sec fold">
      <summary>
        <h2>{title}</h2>
        {sum && <span className="fold-sum">{sum}</span>}
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}
