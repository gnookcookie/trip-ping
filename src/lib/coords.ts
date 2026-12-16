/**
 * 구글 지도에서 복사해 온 좌표·주소에서 위도·경도 꺼내기.
 * - "33.5215, 130.5349" (지도를 길게 눌러 나오는 숫자)
 * - https://www.google.com/maps/place/…/@33.52,130.53,17z/…!3d33.52!4d130.53
 * - …?q=33.52,130.53  /  …?ll=…  /  …?query=…
 * 짧은 공유 링크(maps.app.goo.gl)는 서버 없이 열어 볼 수 없어 읽지 못한다.
 */
export type Parsed = { lat: number; lng: number } | 'short' | null

const ok = (lat: number, lng: number) => Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)

export function parseCoords(text: string): Parsed {
  const s = decodeURIComponent(text.trim())
  if (!s) return null
  if (/goo\.gl|maps\.app/i.test(s)) return 'short'
  const pick = (re: RegExp) => {
    const m = s.match(re)
    if (!m) return null
    const lat = Number(m[1]), lng = Number(m[2])
    return ok(lat, lng) ? { lat, lng } : null
  }
  const N = '(-?\\d{1,3}\\.\\d+)'
  return (
    pick(new RegExp(`!3d${N}!4d${N}`)) ?? // 장소 핀 자체의 좌표 (가장 정확)
    pick(new RegExp(`[?&](?:q|ll|query|destination)=${N},\\s*${N}`)) ??
    pick(new RegExp(`@${N},${N}`)) ??
    pick(new RegExp(`^\\(?${N}\\s*[, ]\\s*${N}\\)?$`)) ??
    pick(new RegExp(`${N},\\s*${N}`))
  )
}

/** 구글 지도에서 장소 찾기 (여기서 좌표를 복사해 온다) */
export const searchUrl = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
