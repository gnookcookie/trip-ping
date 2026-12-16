import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { Day, TripEvent } from '../types'
import { KIND_COLOR } from '../lib/kind'
import { IconNav, IconTarget } from './Icons'
import { hideBroken, photoFor } from '../lib/photos'
import { buildRoute, curve, km, osrmUrl, type Mode, type Segment, type View } from '../lib/route'
import { legUrl } from '../lib/links'
import ROUTES_JSON from '../data/routes.json'

maplibregl.setWorkerUrl(workerUrl)

// 키가 필요 없는 무료 지도(OpenFreeMap). 글자 층은 빼서 깔끔하게
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'

const MODE_COLOR: Record<Mode, string> = { walk: '#2F5BEA', car: '#E8791A', transit: '#8B5CF6' }
const MODE_ICON: Record<Mode, string> = { walk: '🚶', car: '🚗', transit: '🚃' }
const MODE_GMAP: Record<Mode, 'walking' | 'driving' | 'transit'> = { walk: 'walking', car: 'driving', transit: 'transit' }

// 미리 계산한 길(routes.json) + 이 폰에서 새로 받은 길
const ROUTES = ROUTES_JSON as unknown as Record<string, [number, number][]>
const CACHE_KEY = 'trip.routes'
function readCache(): Record<string, [number, number][]> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}')
  } catch {
    return {}
  }
}
function pathOf(s: Segment, cache: Record<string, [number, number][]>): [number, number][] {
  if (s.mode === 'transit') return curve(s.from, s.to)
  return ROUTES[s.key] ?? cache[s.key] ?? curve(s.from, s.to)
}
function lengthKm(path: [number, number][]) {
  let d = 0
  for (let i = 1; i < path.length; i++) d += km({ lng: path[i - 1][0], lat: path[i - 1][1] }, { lng: path[i][0], lat: path[i][1] })
  return d
}
/** 구간 설명: 이름표가 있으면 그대로, 걷기는 거리·시간 */
function legText(s: Segment, path: [number, number][]) {
  if (s.label) return s.label
  const d = lengthKm(path)
  if (s.mode === 'walk') return `걷기 · ${d < 1 ? `${Math.round(d * 1000 / 10) * 10}m` : `${d.toFixed(1)}km`} · 약 ${Math.max(1, Math.round((d / 4.5) * 60))}분`
  return s.mode === 'car' ? '차로 이동' : '대중교통으로 이동'
}

interface Props {
  day: Day
  days: Day[]
  onPickDay: (n: number) => void
  prev?: Day
  view: View
  groupFromDay: number
  focusId: string | null
  onOpen: (e: TripEvent) => void
  onFocus: (id: string) => void
}

export function MapView({ day, days, onPickDay, prev, view, groupFromDay, focusId, onOpen, onFocus }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const markers = useRef<Map<string, HTMLElement>>(new Map())
  const meMarker = useRef<maplibregl.Marker | null>(null)
  const watchId = useRef<number | null>(null)
  const [locating, setLocating] = useState(false)
  const route = useMemo(() => buildRoute(day, prev, view, groupFromDay), [day, prev, view, groupFromDay])
  const stops = useMemo(() => route.stops.filter((s) => s.kind === 'stop'), [route])
  const [cache, setCache] = useState(readCache)
  const legLabels = useRef<maplibregl.Marker[]>([])

  // 미리 계산해 두지 않은 걷기·차 구간은 온라인일 때 받아서 이 폰에 저장
  useEffect(() => {
    const missing = route.segments.filter((s) => s.mode !== 'transit' && !ROUTES[s.key] && !cache[s.key])
    if (!missing.length || !navigator.onLine) return
    let alive = true
    ;(async () => {
      const next = { ...cache }
      for (const s of missing) {
        try {
          const j = await (await fetch(osrmUrl(s))).json()
          if (j.code === 'Ok') next[s.key] = j.routes[0].geometry.coordinates
        } catch {
          /* 곡선으로 둔다 */
        }
      }
      if (!alive) return
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(next))
      } catch {
        /* 무시 */
      }
      setCache(next)
    })()
    return () => {
      alive = false
    }
  }, [route, cache])

  // 지도 만들기
  useEffect(() => {
    if (!box.current) return
    const m = new maplibregl.Map({
      container: box.current,
      style: STYLE_URL,
      center: [136.85, 35.1],
      zoom: 10,
      attributionControl: { compact: true },
      dragRotate: false,
    })
    m.touchZoomRotate.disableRotation()
    m.on('style.load', () => {
      for (const l of m.getStyle().layers ?? []) if (l.type === 'symbol') m.removeLayer(l.id)
    })
    map.current = m
    return () => {
      m.remove()
      map.current = null
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current)
    }
  }, [])

  // 그날의 핀과 동선
  useEffect(() => {
    const m = map.current
    if (!m) return
    markers.current.forEach((el) => el.remove())
    markers.current.clear()
    legLabels.current.forEach((mk) => mk.remove())
    legLabels.current = []

    let n = 0
    route.stops.forEach((s) => {
      const el = document.createElement('button')
      const ll: [number, number] = [s.lng, s.lat]
      if (s.kind !== 'stop') {
        el.className = `pin anchor ${s.kind}`
        el.textContent = s.kind === 'start' ? '출발' : '도착'
        el.setAttribute('aria-label', `${el.textContent}: ${s.title}`)
        el.title = s.title
      } else {
        const e = s.event!
        n += 1
        el.className = `pin${e.meetup ? ' meet' : ''}`
        el.style.setProperty('--pin-bg', KIND_COLOR[e.kind].bg)
        el.setAttribute('aria-label', `${n}. ${e.title}`)
        el.textContent = String(n)
        el.addEventListener('click', (ev) => {
          ev.stopPropagation()
          onFocus(e.id)
        })
      }
      new maplibregl.Marker({ element: el }).setLngLat(ll).addTo(m)
      markers.current.set(s.key, el)
    })

    const paths = route.segments.map((s) => pathOf(s, cache))
    // 이름표: 대중교통·차 구간 가운데에
    route.segments.forEach((s, i) => {
      if (s.mode === 'walk' || !s.label) return
      const p = paths[i][Math.floor(paths[i].length / 2)]
      const el = document.createElement('div')
      el.className = `leg-label ${s.mode}`
      el.textContent = `${MODE_ICON[s.mode]} ${s.label}`
      legLabels.current.push(new maplibregl.Marker({ element: el }).setLngLat(p).addTo(m))
    })

    const draw = () => {
      const data: maplibregl.GeoJSONSourceSpecification['data'] = {
        type: 'FeatureCollection',
        features: route.segments.map((s, i) => ({ type: 'Feature', properties: { mode: s.mode }, geometry: { type: 'LineString', coordinates: paths[i] } })),
      }
      const src = m.getSource('route') as maplibregl.GeoJSONSource | undefined
      if (src) src.setData(data)
      else {
        m.addSource('route', { type: 'geojson', data })
        m.addLayer({ id: 'route-casing', type: 'line', source: 'route', paint: { 'line-color': '#FFFFFF', 'line-width': 8 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
        m.addLayer({ id: 'route-car', type: 'line', source: 'route', filter: ['==', ['get', 'mode'], 'car'], paint: { 'line-color': MODE_COLOR.car, 'line-width': 5 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
        m.addLayer({ id: 'route-transit', type: 'line', source: 'route', filter: ['==', ['get', 'mode'], 'transit'], paint: { 'line-color': MODE_COLOR.transit, 'line-width': 4, 'line-dasharray': [2.4, 1.6] }, layout: { 'line-cap': 'butt', 'line-join': 'round' } })
        m.addLayer({ id: 'route-walk', type: 'line', source: 'route', filter: ['==', ['get', 'mode'], 'walk'], paint: { 'line-color': MODE_COLOR.walk, 'line-width': 4, 'line-dasharray': [0.1, 1.8] }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
      }
      const all = [...route.stops.map((s) => [s.lng, s.lat] as [number, number]), ...paths.flat()]
      if (all.length) {
        const b = all.reduce((acc, c) => acc.extend(c), new maplibregl.LngLatBounds(all[0], all[0]))
        m.fitBounds(b, { padding: { top: 140, bottom: 270, left: 48, right: 48 }, maxZoom: 15, duration: 0 })
      }
    }
    if (m.isStyleLoaded()) draw()
    else m.once('load', draw)
  }, [route, cache, onFocus])

  // 선택한 장소로 이동
  useEffect(() => {
    markers.current.forEach((el, id) => el.classList.toggle('on', id === focusId))
    const s = stops.find((x) => x.key === focusId)
    if (s && map.current) {
      map.current.easeTo({ center: [s.lng, s.lat], zoom: Math.max(map.current.getZoom(), 13), padding: { top: 60, bottom: 240, left: 0, right: 0 }, duration: 600 })
      document.getElementById(`card-${s.key}`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }, [focusId, stops])

  // 내 위치: 이 폰에서만 보이고 어디에도 보내지 않는다
  const toggleLocate = () => {
    const m = map.current
    if (!m) return
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(watchId.current)
      watchId.current = null
      meMarker.current?.remove()
      meMarker.current = null
      setLocating(false)
      return
    }
    setLocating(true)
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const ll: [number, number] = [pos.coords.longitude, pos.coords.latitude]
        if (!meMarker.current) {
          const el = document.createElement('div')
          el.className = 'me-dot'
          meMarker.current = new maplibregl.Marker({ element: el }).setLngLat(ll).addTo(m)
          m.easeTo({ center: ll, zoom: Math.max(m.getZoom(), 14) })
        } else meMarker.current.setLngLat(ll)
      },
      () => setLocating(false),
      { enableHighAccuracy: true, maximumAge: 10000 },
    )
  }

  return (
    <div className="mapscreen">
      <div ref={box} className="map" />
      <div className="map-top">
        <div className="map-title">
          <strong>{day.label ?? day.day}일차 동선</strong>
          <span>{stops.length}곳 · 집합 {stops.filter((s) => s.event?.meetup).length}번</span>
        </div>
        <button className={`icon-btn float ${locating ? 'on' : ''}`} onClick={toggleLocate} aria-label="내 위치 보기 (나만 보임)" aria-pressed={locating}>
          <IconTarget />
        </button>
      </div>
      <nav className="map-days" aria-label="날짜 선택">
        {days.map((d) => (
          <button key={d.day} className={d.day === day.day ? 'on' : ''} aria-pressed={d.day === day.day} onClick={() => onPickDay(d.day)}>
            <b>{d.label ?? d.day}</b>
            <small>{Number(d.date.slice(5, 7))}/{Number(d.date.slice(8))}</small>
          </button>
        ))}
      </nav>
      <div className="map-cards">
        {stops.length === 0 && <div className="mcard empty-card">이날은 지도에 찍을 장소가 없어요</div>}
        {stops.map((s, i) => {
          const e = s.event!
          const c = KIND_COLOR[e.kind]
          const segIdx = route.segments.findIndex((g) => g.to.key === s.key)
          const seg = route.segments[segIdx]
          return (
            <article
              key={s.key}
              id={`card-${s.key}`}
              className={`mcard ${focusId === s.key ? 'on' : ''}`}
              style={{ background: c.bg }}
              onClick={() => onFocus(e.id)}
            >
              <div className="mcard-head">
                <span className={`mnum${e.meetup ? ' meet' : ''}`}>{i + 1}</span>
                <strong>{e.title}</strong>
                {photoFor(e.id) && <img className="mthumb" src={photoFor(e.id)!.src} alt="" referrerPolicy="no-referrer" onError={hideBroken} />}
              </div>
              <span className="mcard-time" style={{ color: c.ink }}>
                {e.start ?? e.slot}{e.end ? ` – ${e.end}` : ''}{e.meetup ? ' · 집합' : e.mode === '분산' ? ' · 각자' : ''}
              </span>
              {seg && (
                <span className="mcard-leg">
                  <i style={{ background: MODE_COLOR[seg.mode] }} />
                  {seg.from.kind === 'start' ? '숙소에서 ' : ''}{legText(seg, pathOf(seg, cache))}
                </span>
              )}
              <div className="mcard-btns">
                <button className="btn small" onClick={(ev) => { ev.stopPropagation(); onOpen(e) }}>정보</button>
                {seg && (
                  <a className="btn small dark" href={legUrl(seg.from, { lat: s.lat, lng: s.lng, place: e.place }, MODE_GMAP[seg.mode])} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()}>
                    <IconNav /> 이 구간 길찾기
                  </a>
                )}
              </div>
            </article>
          )
        })}
        {route.stops.at(-1)?.kind === 'end' && (() => {
          const seg = route.segments.at(-1)!
          return (
            <article className="mcard end-card">
              <div className="mcard-head">
                <span className="mnum anchor">도착</span>
                <strong>{seg.to.title}</strong>
              </div>
              <span className="mcard-leg"><i style={{ background: MODE_COLOR[seg.mode] }} />{legText(seg, pathOf(seg, cache))}</span>
              <div className="mcard-btns">
                <a className="btn small dark" href={legUrl(seg.from, seg.to, MODE_GMAP[seg.mode])} target="_blank" rel="noreferrer"><IconNav /> 숙소까지 길찾기</a>
              </div>
            </article>
          )
        })()}
      </div>
    </div>
  )
}
