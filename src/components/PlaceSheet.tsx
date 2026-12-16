import { useEffect, useRef, useState } from 'react'
import type { TripEvent } from '../types'
import { KIND_COLOR } from '../lib/kind'
import { directionsUrl, viewUrl } from '../lib/links'
import { IconClose, IconMap, IconNav, IconPin } from './Icons'
import { hideBroken, photoFor } from '../lib/photos'

interface Props {
  event: TripEvent | null
  onClose: () => void
  onShowOnMap?: (e: TripEvent) => void
  onEdit?: (e: TripEvent) => void
}

/** 아래에서 올라오는 장소 정보 카드. 손잡이를 끌어내리면 닫힌다. */
export function PlaceSheet({ event, onClose, onShowOnMap, onEdit }: Props) {
  const [shown, setShown] = useState<TripEvent | null>(event)
  const [drag, setDrag] = useState(0)
  const startY = useRef<number | null>(null)

  useEffect(() => {
    if (event) setShown(event)
  }, [event])

  const open = !!event
  const e = shown
  if (!e) return null
  const c = KIND_COLOR[e.kind]
  const photo = photoFor(e.id)
  const photoTarget = e.place?.ja ? e.place : e.options?.find((o) => o.ja && !o.near)

  const down = (ev: React.PointerEvent) => {
    startY.current = ev.clientY
    ;(ev.target as HTMLElement).setPointerCapture(ev.pointerId)
  }
  const move = (ev: React.PointerEvent) => {
    if (startY.current !== null) setDrag(Math.max(0, ev.clientY - startY.current))
  }
  const up = () => {
    if (drag > 90) onClose()
    setDrag(0)
    startY.current = null
  }

  return (
    <div className={`sheet-wrap ${open ? 'open' : ''}`} onTransitionEnd={() => !open && setShown(null)}>
      <div className="sheet-backdrop" onClick={onClose} />
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={e.title}
        style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}
      >
        <div className="sheet-handle" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span />
        </div>
        {photo && (
          <figure className="sheet-photo">
            <img src={photo.src} alt={e.title} referrerPolicy="no-referrer" onError={hideBroken} />
          </figure>
        )}
        <div className="sheet-top" style={{ background: c.bg }}>
          <div>
            <span className="sheet-kind" style={{ color: c.ink }}>
              {e.kind}
              {e.start ? ` · ${e.start}${e.end ? ` – ${e.end}` : '~'}` : e.slot ? ` · ${e.slot}` : ''}
            </span>
            <h2>{e.title}</h2>
            <div className="badges">
              {e.meetup && <span className="badge dark">집합</span>}
              {e.who === 'group' && <span className="badge">일행 일정</span>}
              {e.who === 'owner' && <span className="badge">본인만</span>}
              {e.mode === '분산' && <span className="badge line">각자 자유</span>}
              {e.move && <span className="badge">{e.move.by}{e.move.duration ? ` ${e.move.duration}` : ''}</span>}
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="닫기"><IconClose /></button>
        </div>

        <div className="sheet-body">
          {e.info?.summary && <p className="summary">{e.info.summary}</p>}

          {e.info?.highlights && (
            <div className="row">
              <span className="row-label" style={{ background: '#FDECE8', color: '#B4361F' }}>추천</span>
              <div className="chips">{e.info.highlights.map((h) => <span key={h} className="chip">{h}</span>)}</div>
            </div>
          )}
          {e.options && (
            <div className="opt-list">
              <span className="row-label" style={{ background: '#EEF1F7', color: '#374151', alignSelf: 'flex-start' }}>
                {e.kind === '식사' ? '후보' : '둘러볼 곳'}
              </span>
              {e.options.map((o, i) => (
                <div key={o.name} className="opt">
                  {photoFor(`${e.id}-opt-${i}`) && <img className="opt-thumb" src={photoFor(`${e.id}-opt-${i}`)!.src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={hideBroken} />}
                  <div className="opt-text">
                    <strong>{o.name}</strong>
                    {o.note && <span>{o.note}</span>}
                  </div>
                  {o.ja && o.near && (
                    <div className="opt-links">
                      <a className="near" href={viewUrl(o)} target="_blank" rel="noreferrer" aria-label={`${o.name} 주변 검색`}>검색</a>
                    </div>
                  )}
                  {o.ja && !o.near && (
                    <div className="opt-links">
                      <a href={viewUrl(o)} target="_blank" rel="noreferrer" aria-label={`${o.name} 지도에서 보기`}><IconMap /></a>
                      <a href={directionsUrl(o)} target="_blank" rel="noreferrer" aria-label={`${o.name} 길찾기`} className="dark"><IconNav /></a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {e.info?.tips?.map((t) => (
            <div className="row" key={t}>
              <span className="row-label" style={{ background: '#D9F4E6', color: '#166534' }}>팁</span>
              <p>{t}</p>
            </div>
          ))}
          {e.info?.hours && (
            <div className="row">
              <span className="row-label" style={{ background: '#EEF1F7', color: '#374151' }}>시간</span>
              <p className="muted">{e.info.hours}</p>
            </div>
          )}

          {photoTarget && (
            <a className="link-btn" href={viewUrl(photoTarget)} target="_blank" rel="noreferrer">
              구글 지도에서 사진 보기
            </a>
          )}

          {e.place && (
            <>
              <p className="place-line"><IconPin size={14} /> {e.place.name}</p>
              <div className="btn-row">
                <a className="btn" href={viewUrl(e.place)} target="_blank" rel="noreferrer">
                  <IconMap /> 지도에서 보기
                </a>
                <a className="btn dark" href={directionsUrl(e.place)} target="_blank" rel="noreferrer">
                  <IconNav /> 길찾기
                </a>
              </div>
              {onShowOnMap && e.place.lat != null && (
                <button className="link-btn" onClick={() => onShowOnMap(e)}>오늘 동선 지도에서 위치 보기</button>
              )}
            </>
          )}
          {onEdit && <button className="btn edit-btn" onClick={() => onEdit(e)}>✏️ 이 일정 고치기</button>}
        </div>
      </section>
    </div>
  )
}
