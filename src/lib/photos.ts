/**
 * 사진: 일정에 적힌 사진 링크(photo)를 쓴다. 앱에 사진 파일을 넣지 않는다.
 * 링크가 깨지면 그 사진은 조용히 숨긴다.
 */
import type { AiTrip } from './aiTrip'

export interface Photo {
  src: string
}

const map = new Map<string, string>()

/** 여행이 바뀔 때마다 등록: 일정 ID → 사진, 'day-N' → 그날 첫 사진 */
export function registerPhotos(t: AiTrip | null) {
  map.clear()
  t?.days.forEach((d, i) => {
    let first = ''
    for (const it of d.items) {
      if (!it.photo || !it.id) continue
      map.set(it.id, it.photo)
      first ||= it.photo
    }
    if (first) map.set(`day-${i + 1}`, first)
  })
}

export function photoFor(id: string | undefined): Photo | undefined {
  const u = id ? map.get(id) : undefined
  return u ? { src: u } : undefined
}

/** <img onError={hideBroken}>: 깨진 사진은 감추고, 사진을 감싼 칸이 있으면 그것도 감춘다 */
export function hideBroken(e: React.SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget
  img.style.display = 'none'
  const box = img.closest('figure, .cover')
  if (box instanceof HTMLElement) box.style.display = 'none'
}

/** 사진 링크가 실제로 열리는지 (10초 안에) */
export function canLoad(src: string): Promise<boolean> {
  return new Promise((ok) => {
    const img = new Image()
    const t = setTimeout(() => ok(false), 10000)
    img.onload = () => {
      clearTimeout(t)
      ok(img.naturalWidth > 0)
    }
    img.onerror = () => {
      clearTimeout(t)
      ok(false)
    }
    img.referrerPolicy = 'no-referrer'
    img.src = src
  })
}
