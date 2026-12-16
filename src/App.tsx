import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { TripEvent } from './types'
import { getNow } from './lib/time'
import { fromAi } from './lib/aiTrip'
import { getTrip, saveTrip, subscribe } from './lib/store'
import { readSharedFromUrl } from './lib/share'
import { registerPhotos } from './lib/photos'
import { Schedule } from './components/Schedule'
import { PlaceSheet } from './components/PlaceSheet'
import { TabBar, type Tab } from './components/TabBar'
import { TripInfo } from './components/TripInfo'
import { PrepTab } from './components/PrepTab'
import { Importer } from './components/Importer'
import { EditSheet, loadDraft, type EditTarget } from './components/EditSheet'
import { findItem } from './lib/store'

// 지도 라이브러리는 크기가 커서 지도 탭을 열 때 불러온다
const MapView = lazy(() => import('./components/MapView').then((m) => ({ default: m.MapView })))

export default function App() {
  const now = useMemo(getNow, [])
  const [saved, setSaved] = useState(getTrip)
  const [msg, setMsg] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const toast = useCallback((m: string) => {
    setMsg(m)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg(null), 2600)
  }, [])

  useEffect(() => {
    const off = subscribe(() => setSaved(getTrip()))
    // 공유 링크로 들어왔으면 그 일정을 이 폰에 저장
    readSharedFromUrl().then((t) => {
      if (!t) return
      const mine = getTrip()
      if (mine && mine.title !== t.title && !window.confirm(`'${mine.title}' 대신 '${t.title}' 일정으로 바꿀까요?`)) return
      if (mine && mine.title === t.title && mine.updatedAt && t.updatedAt && mine.updatedAt > t.updatedAt) {
        toast('이 폰의 일정이 더 최신이라 그대로 뒀어요')
        return
      }
      saveTrip(t)
      toast(`'${t.title}' 일정을 받았어요`)
    })
    return off
  }, [toast])

  const trip = useMemo(() => {
    registerPhotos(saved)
    return saved ? fromAi(saved) : null
  }, [saved])
  const days = trip?.days ?? []
  const [dayNo, setDayNo] = useState<number | null>(null)
  const day = days.find((d) => d.day === dayNo) ?? days.find((d) => d.date === now.date) ?? days[0]
  const [tab, setTab] = useState<Tab>('schedule')
  const [sheet, setSheet] = useState<TripEvent | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  // 고치던 일정이 있으면 (구글 지도에 다녀오는 사이 앱이 새로 열린 경우) 그대로 다시 연다
  const [editing, setEditing] = useState<EditTarget | null>(() => loadDraft())
  const editEvent = (e: TripEvent) => {
    const f = findItem(e.id)
    if (!f) return
    setSheet(null)
    setEditing({ date: f[0], item: f[1] })
  }
  const onFocus = useCallback((id: string) => setFocusId(id), [])
  const showOnMap = (e: TripEvent) => {
    setSheet(null)
    setFocusId(e.id)
    setTab('map')
  }

  const Toast = msg ? <div className="toast" role="status">{msg}</div> : null

  if (!trip || !day || importing)
    return (
      <div className="app">
        <main className="main">
          {!trip && !importing ? <Welcome onStart={() => setImporting(true)} /> : (
            <Importer toast={toast} onBack={() => setImporting(false)} onDone={() => { setImporting(false); setDayNo(null); setTab('schedule') }} />
          )}
        </main>
        {Toast}
      </div>
    )

  return (
    <div className="app">
      <main className={`main ${tab === 'map' ? 'full' : ''}`}>
        {tab === 'schedule' && (
          <Schedule currency={trip.currency} days={days} day={day} now={now} view="group" flights={[]} members={trip.members} me={null} onPickDay={setDayNo} onOpen={setSheet} onAdd={() => setEditing({ date: day.date })} />
        )}
        {tab === 'map' && (
          <Suspense fallback={<div className="map-loading">지도 불러오는 중…</div>}>
            <MapView day={day} days={days} onPickDay={setDayNo} prev={days.find((d) => d.day === day.day - 1)} view="group" groupFromDay={1} focusId={focusId} onOpen={setSheet} onFocus={onFocus} />
          </Suspense>
        )}
        {tab === 'prep' && <PrepTab title={trip.title} city={trip.city} days={days} today={now.date} toast={toast} />}
        {tab === 'info' && <TripInfo trip={trip} toast={toast} onReimport={() => setImporting(true)} />}
      </main>
      <TabBar tab={tab} onChange={setTab} />
      <PlaceSheet event={sheet} onClose={() => setSheet(null)} onShowOnMap={tab === 'schedule' ? showOnMap : undefined} onEdit={editEvent} />
      {editing && trip && <EditSheet target={editing} days={days} members={trip.members} currency={trip.currency ?? 'JPY'} onClose={() => setEditing(null)} toast={toast} />}
      {Toast}
    </div>
  )
}

function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <div className="screen setup welcome">
      <div className="hero">
        <span className="hero-emoji" aria-hidden="true">🧳</span>
        <h1>트립핑</h1>
        <p>내 계획이나 AI가 짜 준 일정을 넣으면 시간표와 지도 동선이 한 번에. 일행에게는 링크 하나로 보내요.</p>
      </div>
      <button className="choice" onClick={onStart}>
        <b>여행 만들기</b>
        <span>가입·설정 없이 바로 · 일정은 이 폰에만 저장돼요</span>
      </button>
      <p className="muted small center">일행에게 받은 링크가 있다면 그 링크를 열면 바로 일정이 보여요.</p>
    </div>
  )
}
