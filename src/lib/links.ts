/**
 * 구글 지도 링크.
 * pid(구글 장소 ID)가 있으면 검색 목록 없이 그 장소 카드가 바로 열린다.
 * near가 켜진 항목(편의점·이자카야처럼 특정 가게가 아닌 것)은 '내 주변 검색'으로 연다.
 */
export interface Target {
  name: string
  ja?: string
  lat?: number
  lng?: number
  pid?: string
  near?: boolean
}

const query = (p: Target) => p.ja ?? (p.lat != null && p.lng != null ? `${p.lat},${p.lng}` : p.name)

/** 구글 지도에서 장소 보기 (앱이 있으면 앱으로 열림) */
export function viewUrl(p: Target) {
  const pid = p.pid ? `&query_place_id=${encodeURIComponent(p.pid)}` : ''
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query(p))}${pid}`
}

/** 현재 위치에서 길찾기 (기본: 대중교통) */
export function directionsUrl(p: Target, mode: 'transit' | 'walking' | 'driving' = 'transit') {
  const pid = p.pid ? `&destination_place_id=${encodeURIComponent(p.pid)}` : ''
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query(p))}${pid}&travelmode=${mode}`
}

/** 동선의 한 구간: 앞 장소에서 이 장소까지 구글 지도 길찾기 */
export function legUrl(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number; place?: Target },
  mode: 'transit' | 'walking' | 'driving',
) {
  const dest = to.place ? encodeURIComponent(query(to.place)) : `${to.lat},${to.lng}`
  const pid = to.place?.pid ? `&destination_place_id=${encodeURIComponent(to.place.pid)}` : ''
  return `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${dest}${pid}&travelmode=${mode}`
}
