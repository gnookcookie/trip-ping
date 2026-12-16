import { useEffect, useRef, useState } from 'react'
import type { Day, Member } from '../types'
import type { AiItem } from '../lib/aiTrip'
import { deleteItem, getTrip, upsertItem } from '../lib/store'
import { locateOne } from '../lib/geocode'
import { IconClose } from './Icons'
import { parseCoords, searchUrl } from '../lib/coords'

const TYPES = ['식사', '관광', '쇼핑', '온천', '숙소', '이동', '기타']

export interface EditTarget {
  date: string
  item?: AiItem // 없으면 새 일정
  draft?: Draft // 앱이 다시 열렸을 때 이어 쓰기
}

/** 쓰던 내용. 구글 지도에 다녀오는 사이 앱이 새로 열려도 이어 쓸 수 있게 이 폰에 잠깐 둔다 */
interface Draft {
  date: string; start: string; end: string; title: string; type: string; place: string; local: string; by: string
  cost: string; note: string; who: string[]; options: string; reserved: boolean; photo: string
  pos: { lat: number; lng: number } | null; manual: boolean; paste: string
}
const DRAFT_KEY = 'tp.editDraft'
const DRAFT_HOURS = 24

export function loadDraft(): EditTarget | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null')
    if (!d || Date.now() - d.at > DRAFT_HOURS * 3600e3) return null
    return { date: d.origDate ?? d.draft.date, item: d.item ?? undefined, draft: d.draft }
  } catch {
    return null
  }
}
function keepDraft(origDate: string, item: AiItem | undefined, draft: Draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), origDate, item: item ?? null, draft }))
  } catch {
    /* 저장 공간이 없으면 생략 */
  }
}
export function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY)
  } catch {
    /* 무시 */
  }
}

function fromItem(date: string, it?: AiItem): Draft {
  return {
    date,
    start: it?.time?.split('-')[0] ?? '',
    end: it?.time?.split('-')[1] ?? '',
    title: it?.title ?? '',
    type: it?.type ?? '관광',
    place: it?.place ?? '',
    local: it?.local ?? '',
    by: it?.by ?? '',
    cost: it?.cost ? String(it.cost) : '',
    note: it?.note ?? '',
    who: it?.who ?? [],
    options: (it?.options ?? []).join(', '),
    reserved: !!it?.reserved,
    photo: it?.photo ?? '',
    pos: it?.lat != null && it.lng != null ? { lat: it.lat, lng: it.lng } : null,
    manual: false,
    paste: '',
  }
}

/** 일정 하나 고치기·추가하기. 고친 뒤에는 일행에게 링크를 다시 보내야 한다 */
export function EditSheet({ target, days, members, currency, onClose, toast }: { target: EditTarget; days: Day[]; members: Member[]; currency: string; onClose: () => void; toast: (m: string) => void }) {
  const it = target.item
  const d0 = useRef(target.draft ?? fromItem(target.date, it)).current
  const [date, setDate] = useState(d0.date)
  const [start, setStart] = useState(d0.start)
  const [end, setEnd] = useState(d0.end)
  const [title, setTitle] = useState(d0.title)
  const [type, setType] = useState(d0.type)
  const [place, setPlace] = useState(d0.place)
  const [local, setLocal] = useState(d0.local)
  const [by, setBy] = useState(d0.by)
  const [cost, setCost] = useState(d0.cost)
  const [note, setNote] = useState(d0.note)
  const [who, setWho] = useState<string[]>(d0.who)
  const [options, setOptions] = useState(d0.options)
  const [reserved, setReserved] = useState(d0.reserved)
  const [photo, setPhoto] = useState(d0.photo)
  const [busy, setBusy] = useState(false)
  // 지도 핀 위치: 직접 붙여 넣은 좌표가 있으면 그것을 쓰고, 없으면 장소 이름으로 찾는다
  const [pos, setPos] = useState(d0.pos)
  const [manual, setManual] = useState(d0.manual)
  const [paste, setPaste] = useState(d0.paste)
  const [posMsg, setPosMsg] = useState(d0.manual && d0.pos ? `이 위치로 할게요 (${d0.pos.lat.toFixed(5)}, ${d0.pos.lng.toFixed(5)})` : '')

  const now: Draft = { date, start, end, title, type, place, local, by, cost, note, who, options, reserved, photo, pos, manual, paste }
  const changed = JSON.stringify(now) !== JSON.stringify(fromItem(target.date, it))
  const nowKey = JSON.stringify(now)
  // 바뀐 내용이 있으면 이 폰에 잠깐 둔다
  useEffect(() => {
    if (changed) keepDraft(target.date, it, JSON.parse(nowKey))
    else clearDraft()
  }, [nowKey, changed, it, target.date])

  const close = () => {
    if (changed && !window.confirm('고친 내용을 저장하지 않고 닫을까요?')) return
    clearDraft()
    onClose()
  }

  const pasteClip = async () => {
    try {
      const t = await navigator.clipboard.readText()
      if (!t.trim()) return setPosMsg('복사한 내용이 없어요. 구글 지도에서 숫자를 먼저 복사해 주세요.')
      onPaste(t)
    } catch {
      setPosMsg('이 폰에서는 버튼으로 붙여 넣을 수 없어요. 칸을 길게 눌러 붙여 넣어 주세요.')
    }
  }
  const onPaste = (v: string) => {
    setPaste(v)
    const r = parseCoords(v)
    if (!v.trim()) return setPosMsg('')
    if (r === 'short') return setPosMsg('짧은 공유 링크는 위치를 읽을 수 없어요. 지도를 길게 눌러 나오는 숫자(좌표)를 복사해 주세요.')
    if (!r) return setPosMsg('좌표를 찾지 못했어요. 예) 33.5215, 130.5349')
    setPos(r)
    setManual(true)
    setPosMsg(`이 위치로 할게요 (${r.lat.toFixed(5)}, ${r.lng.toFixed(5)})`)
  }

  const save = async () => {
    if (!title.trim()) return
    setBusy(true)
    const moved = !manual && ((it?.place ?? '') !== place.trim() || (it?.local ?? '') !== local.trim())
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
      lat: moved ? undefined : pos?.lat,
      lng: moved ? undefined : pos?.lng,
    }
    if (!next.options?.length) delete next.options
    // 장소가 바뀌었으면 지도 위치를 다시 찾는다
    if (moved && next.place && type !== '이동') {
      const trip = getTrip()
      const p = trip ? await locateOne(next, trip) : null
      if (p) Object.assign(next, p)
    }
    upsertItem(date, next)
    clearDraft()
    setBusy(false)
    toast(it ? '고쳤어요. 일행에게 링크를 다시 보내 주세요' : '추가했어요. 일행에게 링크를 다시 보내 주세요')
    onClose()
  }

  const remove = () => {
    if (!it?.id || !window.confirm(`'${it.title}' 일정을 지울까요?`)) return
    deleteItem(it.id)
    clearDraft()
    toast('지웠어요')
    onClose()
  }

  return (
    <div className="sheet-wrap open">
      <div className="sheet-backdrop" onClick={close} />
      <section className="sheet form-sheet edit-sheet" role="dialog" aria-modal="true" aria-label={it ? '일정 고치기' : '일정 추가'}>
        <div className="sheet-handle"><span /></div>
        <div className="form">
          <div className="form-head">
            <h2>{it ? '일정 고치기' : '일정 추가'}</h2>
            <button className="icon-btn" onClick={close} aria-label="닫기"><IconClose /></button>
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
          {(place.trim() || local.trim()) && type !== '이동' && (
            <div className="ef pos-box">
              <span>지도 위치 {manual ? '· 직접 넣음' : pos ? '· 자동으로 찾음' : '· 저장할 때 찾아요'}</span>
              <p className="muted small">지도 핀이 엉뚱한 곳에 있으면 구글 지도에서 좌표를 복사해 붙여 넣으세요.</p>
              <details className="pos-help">
                <summary>어떻게 복사하나요?</summary>
                <ol>
                  <li><b>구글 지도에서 찾기</b>를 눌러 장소를 열어요.</li>
                  <li>지도에서 그 건물 위를 <b>길게 눌러요</b>. 빨간 핀이 꽂혀요.</li>
                  <li>아래쪽 카드에 나온 <b>33.52136, 130.53489</b> 같은 숫자를 눌러 복사해요.
                    <br /><span className="muted">아이폰: 카드를 위로 올리면 숫자가 보여요. 안드로이드: 맨 위 검색창에도 같은 숫자가 있어요.</span></li>
                  <li>이 앱으로 돌아와 <b>붙여 넣기</b>를 눌러요. 쓰던 내용은 그대로 남아 있어요.</li>
                </ol>
                <p className="muted">공유 버튼으로 나오는 짧은 링크(maps.app.goo.gl)는 위치를 읽을 수 없어요. 컴퓨터라면 주소창의 주소를 통째로 붙여 넣어도 돼요.</p>
              </details>
              <a className="btn small dark pos-go" href={searchUrl(local.trim() || place.trim())} target="_blank" rel="noreferrer">구글 지도에서 찾기</a>
              <div className="pos-row">
                <input className="field" value={paste} onChange={(e) => onPaste(e.target.value)} placeholder="예) 33.52136, 130.53489" inputMode="decimal" />
                <button className="btn small" onClick={pasteClip}>붙여 넣기</button>
              </div>
              {posMsg && <p className={`small ${manual ? 'ok' : 'warn'}`}>{posMsg}</p>}
            </div>
          )}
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
