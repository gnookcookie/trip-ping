import { useMemo, useState } from 'react'
import { parseAi, type AiTrip } from '../lib/aiTrip'
import { promptHave, promptPlan, type PlanInput } from '../lib/prompts'
import { saveTrip } from '../lib/store'
import { fillCoords } from '../lib/geocode'
import { copyText } from '../lib/copy'

const STYLES = ['맛집', '쇼핑', '관광', '온천', '카페', '자연', '여유롭게', '빡빡하게']
const GENERIC = /(식당|맛집|시내|근처|인근|주변|숙소|가게|카페)$/

/** 일정 가져오기: 요청문 복사 → AI 답 붙여 넣기 → 미리보기 → 저장 */
export function Importer({ toast, onBack, onDone }: { toast: (m: string) => void; onBack?: () => void; onDone?: () => void }) {
  const [mode, setMode] = useState<'have' | 'plan'>('have')
  const [plan, setPlan] = useState<PlanInput>({ city: '', start: '', end: '', members: '', arrive: '', leave: '', stay: '', styles: [], must: '', budget: '' })
  const [answer, setAnswer] = useState('')
  const [pick, setPick] = useState(0)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')

  const parsed = useMemo((): { trips: AiTrip[] } | { error: string } | null => {
    if (!answer.trim()) return null
    try {
      const trips = parseAi(answer).filter((t) => t && Array.isArray(t.days))
      if (!trips.length) return { error: '여행 일정이 들어 있지 않아요' }
      return { trips }
    } catch {
      return { error: 'AI 답을 읽지 못했어요. 코드 상자 안의 내용을 빠짐없이 복사했는지 확인해 주세요.' }
    }
  }, [answer])

  const trip = parsed && 'trips' in parsed ? parsed.trips[Math.min(pick, parsed.trips.length - 1)] : null
  const warns = useMemo(() => {
    if (!trip) return []
    const items = trip.days.flatMap((d) => d.items)
    const out: string[] = []
    const generic = items.filter((i) => i.place && GENERIC.test(i.place.trim()) && !i.local).length
    if (generic) out.push(`특정 가게가 아닌 장소 ${generic}개는 지도 위치 없이 들어가요`)
    const unknown = [...new Set(items.flatMap((i) => i.who ?? []).filter((n) => !trip.members.includes(n)))]
    if (unknown.length) out.push(`인원 목록에 없는 이름: ${unknown.join(', ')}`)
    const noTime = items.filter((i) => !i.time).length
    if (noTime) out.push(`시간이 없는 일정 ${noTime}개는 그날 맨 위에 따로 보여요`)
    return out
  }, [trip])

  const copy = async (text: string) => {
    if (await copyText(text)) toast('요청문을 복사했어요. AI에게 붙여 넣으세요')
  }
  const save = async () => {
    if (!trip) return
    setBusy(true)
    try {
      // 좌표가 없는 장소는 지도에 찍을 수 있게 찾아 본다 (1초에 하나)
      const { trip: filled, unsure } = await fillCoords(trip, (d, n) => setProgress(`장소 위치 찾는 중 ${d}/${n}`))
      saveTrip(filled)
      toast(unsure.length ? `저장했어요. 위치가 이상한 ${unsure.length}곳은 지도에서 뺐어요 (${unsure.slice(0, 2).join(', ')}${unsure.length > 2 ? ' 등' : ''})` : '일정을 저장했어요')
      onDone?.()
    } catch (e) {
      toast(`저장하지 못했어요: ${(e as Error).message}`)
    } finally {
      setBusy(false)
      setProgress('')
    }
  }
  const set = (k: keyof PlanInput) => (e: React.ChangeEvent<HTMLInputElement>) => setPlan({ ...plan, [k]: e.target.value })

  return (
    <div className="screen setup">
      {onBack && <button className="link-btn back" onClick={onBack}>← 처음으로</button>}
      <h1 className="tab-title">일정 가져오기</h1>

      <div className="seg2" role="tablist">
        <button role="tab" aria-selected={mode === 'have'} className={mode === 'have' ? 'on' : ''} onClick={() => setMode('have')}>계획이 있어요</button>
        <button role="tab" aria-selected={mode === 'plan'} className={mode === 'plan' ? 'on' : ''} onClick={() => setMode('plan')}>AI가 짜 주세요</button>
      </div>

      <section className="step-card">
        <span className="step-no">1</span>
        {mode === 'have' ? (
          <>
            <b>요청문을 복사해서 AI에게 보내기</b>
            <p className="muted small">ChatGPT · Gemini · Claude 어디든 괜찮아요. 요청문을 붙여 넣고, 그 아래에 내 계획(엑셀, 메모, 캡처)을 붙이거나 첨부하세요.</p>
            <button className="btn dark" onClick={() => copy(promptHave())}>요청문 복사</button>
          </>
        ) : (
          <>
            <b>여행 조건을 적고 요청문 복사</b>
            <div className="form">
              <label>도시<input className="field" value={plan.city} onChange={set('city')} placeholder="예) 오사카" /></label>
              <div className="row2">
                <label>가는 날<input className="field" type="date" value={plan.start} onChange={set('start')} /></label>
                <label>오는 날<input className="field" type="date" value={plan.end} onChange={set('end')} /></label>
              </div>
              <label>함께 가는 사람 (이름, 쉼표로)<input className="field" value={plan.members} onChange={set('members')} placeholder="예) 나, 민지, 서준" /></label>
              <div className="row2">
                <label>첫날 도착<input className="field" value={plan.arrive} onChange={set('arrive')} placeholder="예) 10:00 공항 도착" /></label>
                <label>마지막 날 출발<input className="field" value={plan.leave} onChange={set('leave')} placeholder="예) 18:00 공항 출발" /></label>
              </div>
              <label>숙소 위치 (정했으면)<input className="field" value={plan.stay} onChange={set('stay')} placeholder="예) 난바역 근처" /></label>
              <div className="chips">
                {STYLES.map((s) => (
                  <button
                    key={s}
                    className={plan.styles.includes(s) ? 'on' : ''}
                    aria-pressed={plan.styles.includes(s)}
                    onClick={() => setPlan({ ...plan, styles: plan.styles.includes(s) ? plan.styles.filter((x) => x !== s) : [...plan.styles, s] })}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <label>꼭 가고 싶은 곳<input className="field" value={plan.must} onChange={set('must')} placeholder="예) 유니버설 스튜디오, 오코노미야키" /></label>
              <label>1인 하루 예산<input className="field" value={plan.budget} onChange={set('budget')} placeholder="예) 10000엔" /></label>
            </div>
            <button className="btn dark" disabled={!plan.city || !plan.start || !plan.end} onClick={() => copy(promptPlan(plan))}>요청문 복사</button>
            <p className="muted small">AI가 짠 일정은 영업시간·휴무가 틀릴 수 있어요. 마음에 안 들면 AI에게 "3일차는 여유 있게"처럼 고쳐 달라고 한 뒤 다시 붙여 넣으세요.</p>
          </>
        )}
      </section>

      <section className="step-card">
        <span className="step-no">2</span>
        <b>AI 답을 통째로 붙여 넣기</b>
        <textarea className="field area" rows={6} value={answer} onChange={(e) => { setAnswer(e.target.value); setPick(0) }} placeholder='AI가 준 코드 상자 내용 { "title": … }' />
        {parsed && 'error' in parsed && <span className="err">{parsed.error}</span>}
      </section>

      {trip && parsed && 'trips' in parsed && (
        <section className="step-card">
          <span className="step-no">3</span>
          <b>확인하고 저장</b>
          {parsed.trips.length > 1 && (
            <div className="chips">
              {parsed.trips.map((t, i) => (
                <button key={i} className={i === pick ? 'on' : ''} onClick={() => setPick(i)}>{t.title}</button>
              ))}
            </div>
          )}
          <div className="preview">
            <strong>{trip.title}</strong>
            <span className="muted small">
              {trip.days[0]?.date} ~ {trip.days.at(-1)?.date} · {trip.days.length}일 · {trip.members.join(', ')}
            </span>
            <ul>
              {trip.days.map((d, i) => (
                <li key={d.date}>
                  <b>{i + 1}일차</b> {d.title || d.date} <span className="muted small">일정 {d.items.length}개</span>
                </li>
              ))}
            </ul>
            {trip.wishlist && trip.wishlist.length > 0 && <span className="muted small">가고 싶은 곳 {trip.wishlist.length}곳</span>}
          </div>
          {warns.map((w) => <p key={w} className="warn small">· {w}</p>)}
          <button className="btn dark" disabled={busy} onClick={save}>{busy ? progress || '저장하는 중…' : '이 일정으로 저장'}</button>
          <p className="muted small">이미 일정이 있으면 새 일정으로 바뀌어요. 장소 위치를 찾느라 일정 수만큼 몇십 초 걸릴 수 있어요.</p>
        </section>
      )}
    </div>
  )
}
