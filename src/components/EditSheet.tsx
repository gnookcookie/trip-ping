import { useState } from 'react'
import type { Day, Member } from '../types'
import type { AiItem } from '../lib/aiTrip'
import { deleteItem, getTrip, upsertItem } from '../lib/store'
import { locateOne } from '../lib/geocode'
import { IconClose } from './Icons'

const TYPES = ['식사', '관광', '쇼핑', '온천', '숙소', '이동', '기타']

export interface EditTarget {
  date: string
  item?: AiItem // 없으면 새 일정
}

/** 일정 하나 고치기·추가하기. 고친 뒤에는 일행에게 링크를 다시 보내야 한다 */
export function EditSheet({ target, days, members, currency, onClose, toast }: { target: EditTarget; days: Day[]; members: Member[]; currency: string; onClose: () => void; toast: (m: string) => void }) {
  const it = target.item
  const [date, setDate] = useState(target.date)
  const [start, setStart] = useState(it?.time?.split('-')[0] ?? '')
  const [end, setEnd] = useState(it?.time?.split('-')[1] ?? '')
  const [title, setTitle] = useState(it?.title ?? '')
  const [type, setType] = useState(it?.type ?? '관광')
  const [place, setPlace] = useState(it?.place ?? '')
  const [local, setLocal] = useState(it?.local ?? '')
  const [by, setBy] = useState(it?.by ?? '')
  const [cost, setCost] = useState(it?.cost ? String(it.cost) : '')
  const [note, setNote] = useState(it?.note ?? '')
  const [who, setWho] = useState<string[]>(it?.who ?? [])
  const [options, setOptions] = useState((it?.options ?? []).join(', '))
  const [reserved, setReserved] = useState(!!it?.reserved)
  const [photo, setPhoto] = useState(it?.photo ?? '')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (!title.trim()) return
    setBusy(true)
    const moved = (it?.place ?? '') !== place.trim() || (it?.local ?? '') !== local.trim()
    const next: AiItem = {
      id: it?.id,
      time: start ? (end ? `${start}-${end}` : start) : undefined,
      title: title.trim(),
      type,
      place: place.trim() || undefined,
      local: local.trim() || undefined,
      by: type === '이동' ? by.trim() || undefined : undefined,
      cost: Number(cost.replace(/[^\d.]/g, '')) || undefined,
      note: note.trim() || undefined,
      who: who.length && who.length < members.length ? who : undefined,
      options: options.split(',').map((s) => s.trim()).filter(Boolean),
      reserved: reserved || undefined,
      photo: photo.trim() || undefined,
      lat: moved ? undefined : it?.lat,
      lng: moved ? undefined : it?.lng,
    }
    if (!next.options?.length) delete next.options
    // 장소가 바뀌었으면 지도 위치를 다시 찾는다
    if (moved && next.place && type !== '이동') {
      const trip = getTrip()
      const p = trip ? await locateOne(next, trip) : null
      if (p) Object.assign(next, p)
    }
    upsertItem(date, next)
    setBusy(false)
    toast(it ? '고쳤어요. 일행에게 링크를 다시 보내 주세요' : '추가했어요. 일행에게 링크를 다시 보내 주세요')
    onClose()
  }

  const remove = () => {
    if (!it?.id || !window.confirm(`'${it.title}' 일정을 지울까요?`)) return
    deleteItem(it.id)
    toast('지웠어요')
    onClose()
  }

  return (
    <div className="sheet-wrap open">
      <div className="sheet-backdrop" onClick={onClose} />
      <section className="sheet form-sheet edit-sheet" role="dialog" aria-modal="true" aria-label={it ? '일정 고치기' : '일정 추가'}>
        <div className="sheet-handle"><span /></div>
        <div className="form">
          <div className="form-head">
            <h2>{it ? '일정 고치기' : '일정 추가'}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="닫기"><IconClose /></button>
          </div>

          <label className="ef">
            <span>날짜</span>
            <select className="field" value={date} onChange={(e) => setDate(e.target.value)}>
              {days.map((d, i) => (
                <option key={d.date} value={d.date}>{i + 1}일차 · {Number(d.date.slice(5, 7))}/{Number(d.date.slice(8))} {d.title}</option>
              ))}
            </select>
          </label>
          <div className="row2">
            <label className="ef"><span>시작</span><input className="field" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <label className="ef"><span>끝 (없어도 돼요)</span><input className="field" type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
          </div>
          <label className="ef"><span>제목</span><input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예) 오사카성 구경" /></label>
          <div className="ef">
            <span>종류</span>
            <div className="chips">
              {TYPES.map((t) => <button key={t} className={type === t ? 'on' : ''} aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>)}
            </div>
          </div>
          {type === '이동' && (
            <label className="ef"><span>이동 수단</span><input className="field" value={by} onChange={(e) => setBy(e.target.value)} placeholder="예) 미도스지선, 택시, 도보 10분" /></label>
          )}
          <label className="ef"><span>장소 이름</span><input className="field" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="예) 오사카성" /></label>
          <label className="ef"><span>현지어 이름 (지도 검색이 더 정확해져요)</span><input className="field" value={local} onChange={(e) => setLocal(e.target.value)} placeholder="예) 大阪城" /></label>
          <div className="row2">
            <label className="ef"><span>1인 비용 ({currency})</span><input className="field" value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" placeholder="0" /></label>
            <label className="ef check"><input type="checkbox" checked={reserved} onChange={(e) => setReserved(e.target.checked)} /> <span>예약했어요</span></label>
          </div>
          {members.length > 1 && (
            <div className="ef">
              <span>누가 (모두면 비워 두세요)</span>
              <div className="chips">
                {members.map((m) => (
                  <button key={m.id} className={who.includes(m.name) ? 'on' : ''} aria-pressed={who.includes(m.name)} onClick={() => setWho(who.includes(m.name) ? who.filter((x) => x !== m.name) : [...who, m.name])}>{m.name}</button>
                ))}
              </div>
            </div>
          )}
          <label className="ef"><span>후보·대안 (쉼표로)</span><input className="field" value={options} onChange={(e) => setOptions(e.target.value)} placeholder="예) 가게A, 가게B" /></label>
          <label className="ef"><span>메모</span><textarea className="field" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="예) 18:30 예약, 현금만" /></label>
          <label className="ef"><span>사진 링크 (있으면)</span><input className="field" value={photo} onChange={(e) => setPhoto(e.target.value)} inputMode="url" placeholder="https://…" /></label>

          <button className="btn big accent" disabled={!title.trim() || busy} onClick={save}>{busy ? '위치 찾는 중…' : '저장'}</button>
          {it && <button className="btn danger" onClick={remove}>이 일정 지우기</button>}
        </div>
      </section>
    </div>
  )
}
