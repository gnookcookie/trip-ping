import { useState } from 'react'
import type { AiTrip } from '../lib/aiTrip'
import { getTrip, saveTrip } from '../lib/store'
import { copyText } from '../lib/copy'
import { canLoad } from '../lib/photos'

const SKIP = new Set(['이동', '숙소'])

/** 사진 받을 장소 목록: 실제 장소가 있는 일정만, 같은 장소는 한 번 */
function targets(t: AiTrip) {
  const seen = new Map<string, string>()
  for (const d of t.days)
    for (const it of d.items) {
      if (SKIP.has(it.type ?? '') || !it.place) continue
      if (!seen.has(it.place)) seen.set(it.place, it.local ?? '')
    }
  return [...seen].map(([name, local]) => ({ name, local }))
}

export function photoPrompt(t: AiTrip, onlyMissing: boolean) {
  const has = new Set(t.days.flatMap((d) => d.items).filter((i) => i.photo).map((i) => i.place))
  const list = targets(t).filter((p) => !onlyMissing || !has.has(p.name))
  return `아래 장소마다 그 장소의 대표 사진 이미지 주소를 웹에서 찾아 줘. (${t.city ?? ''} 여행)
- 주소는 브라우저에서 바로 열리는 이미지 파일 주소여야 해 (.jpg .png .webp 등, 위키미디어 공용·공식 사이트·관광청 사이트 우선).
- 직접 확인하지 못한 주소를 지어내지 마. 못 찾은 곳은 빼.
- 답은 { "장소 이름": "https://…" } 형태의 JSON 하나로만 줘. 장소 이름은 아래 그대로 써.

${JSON.stringify(list.map((p) => (p.local ? `${p.name} (${p.local})` : p.name)), null, 1)}`
}

function parse(text: string): Record<string, string> | null {
  const m = text.replace(/```(json)?/g, '').match(/\{[\s\S]*\}/)
  if (!m) return null
  try {
    const o = JSON.parse(m[0])
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null
  } catch {
    return null
  }
}
const norm = (s: string) => s.replace(/\s*\(.*\)\s*$/, '').replace(/\s+/g, '').toLowerCase()

/** 정보 탭 '사진 채우기': 요청문 복사 → Gemini·ChatGPT 답 붙여 넣기 → 열리는 사진만 저장 */
export function PhotoFill({ toast }: { toast: (m: string) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState('')
  const t = getTrip()
  if (!t) return null
  const all = targets(t)
  const done = new Set(t.days.flatMap((d) => d.items).filter((i) => i.photo).map((i) => i.place)).size

  const copy = async (onlyMissing: boolean) => {
    const ok = await copyText(photoPrompt(t, onlyMissing))
    toast(ok ? '요청문을 복사했어요. Gemini나 ChatGPT에 붙여 넣으세요' : '복사하지 못했어요')
  }

  const apply = async () => {
    const got = parse(text)
    if (!got) return toast('JSON을 찾지 못했어요. 답 전체를 붙여 넣어 주세요')
    const byName = new Map(Object.entries(got).filter(([, v]) => typeof v === 'string' && /^https?:\/\//.test(v)).map(([k, v]) => [norm(k), v as string]))
    const trip = getTrip()!
    const places = [...new Set(trip.days.flatMap((d) => d.items).filter((i) => i.place && !SKIP.has(i.type ?? '')).map((i) => i.place!))]
    const ok = new Map<string, string>()
    let bad = 0
    for (const [i, p] of places.entries()) {
      const url = byName.get(norm(p))
      if (!url) continue
      setBusy(`사진 확인 중… ${i + 1}/${places.length}`)
      if (await canLoad(url)) ok.set(p, url)
      else bad++
    }
    for (const d of trip.days) for (const it of d.items) if (it.place && ok.has(it.place)) it.photo = ok.get(it.place)
    if (ok.size) saveTrip({ ...trip, updatedAt: undefined })
    setBusy('')
    setText('')
    toast(`사진 ${ok.size}곳 넣었어요${bad ? ` · 열리지 않는 링크 ${bad}개는 뺐어요` : ''}`)
  }

  return (
    <div className="photo-fill">
      <p className="muted small">사진은 Gemini나 ChatGPT에게 부탁해요. 요청문을 복사해 붙여 넣고, 받은 답을 아래에 그대로 붙여 넣으면 열리는 사진만 골라 넣어요.</p>
      <p className="small"><b>{done}</b> / {all.length}곳에 사진이 있어요.</p>
      <div className="btn-row">
        <button className="btn small dark" onClick={() => copy(done > 0)}>{done > 0 ? '사진 없는 곳만 요청문 복사' : '요청문 복사'}</button>
        {done > 0 && <button className="btn small" onClick={() => copy(false)}>전체 다시</button>}
      </div>
      <textarea className="field" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder='받은 답을 붙여 넣으세요. 예) { "오사카성": "https://…jpg" }' />
      <button className="btn accent" disabled={!text.trim() || !!busy} onClick={apply}>{busy || '사진 넣기'}</button>
    </div>
  )
}
