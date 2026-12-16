/**
 * 장소 이름으로 좌표 찾기: OpenStreetMap 무료 검색(Nominatim).
 * 사용 규칙상 1초에 한 번씩만. 못 찾으면 그냥 넘어간다 (지도에서만 빠짐).
 */
import type { AiItem, AiTrip } from './aiTrip'
import { countryOf } from './country'

const GENERIC = /(식당|맛집|시내|근처|인근|주변|숙소|가게|카페|공항 이동)$/

type Box = [number, number, number, number] // 서, 북, 동, 남

async function find(q: string, box?: Box): Promise<{ lat: number; lng: number } | null> {
  try {
    // box가 있으면 그 안에서만 찾는다 (같은 이름의 다른 지역 가게를 막기)
    const vb = box ? `&viewbox=${box.join(',')}&bounded=1` : ''
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1${vb}&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'ko,ja,en' } })
    const j = (await res.json()) as { lat: string; lon: string }[]
    return j[0] ? { lat: Number(Number(j[0].lat).toFixed(5)), lng: Number(Number(j[0].lon).toFixed(5)) } : null
  } catch {
    return null
  }
}

function median(list: AiItem[]) {
  if (!list.length) return null
  const mid = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)]
  return { lat: mid(list.map((i) => i.lat!)), lng: mid(list.map((i) => i.lng!)) }
}

/**
 * 좌표 채우기 + 나라 확인.
 * 1) 좌표가 없는 장소는 OpenStreetMap에서 찾는다.
 * 2) 여행의 주된 나라(+ 출발지 한국)가 아닌 곳에 찍힌 좌표는 다시 찾아 보고, 그래도 아니면 좌표를 빼고 알려 준다.
 * onProgress(완료, 전체). 돌려주는 값: 새 여행과 '위치 확인 필요' 장소 이름들
 */
export async function fillCoords(t: AiTrip, onProgress?: (done: number, total: number) => void): Promise<{ trip: AiTrip; unsure: string[] }> {
  const out: AiTrip = JSON.parse(JSON.stringify(t))
  const items = out.days.flatMap((d) => d.items)
  const cache = new Map<string, { lat: number; lng: number } | null>()

  // 찾는 범위: 여행 도시 둘레 약 200km (근교 포함). 도시를 못 찾으면 AI가 준 좌표들의 가운데
  let box: Box | undefined
  const center = (t.city ? await find(t.city) : null) ?? median(items.filter((i) => i.lat != null && i.type !== '이동'))
  if (center) box = [center.lng - 2.2, center.lat + 1.8, center.lng + 2.2, center.lat - 1.8]
  if (t.city) await new Promise((r) => setTimeout(r, 1100))

  const lookup = async (it: AiItem) => {
    const q = it.local ?? it.place ?? it.title
    if (!cache.has(q)) {
      cache.set(q, (await find(q, box)) ?? (it.place && it.place !== q ? await find(it.place, box) : null))
      await new Promise((r) => setTimeout(r, 1100)) // 무료 검색 사용 규칙: 1초에 한 번
    }
    return cache.get(q) ?? null
  }

  const todo = items.filter((i) => i.type !== '이동' && i.lat == null && (i.local || (i.place && !GENERIC.test(i.place.trim())))).slice(0, 80)
  let n = 0
  for (const it of todo) {
    const p = await lookup(it)
    if (p) Object.assign(it, p)
    onProgress?.(++n, todo.length)
  }

  // 나라 확인: 가장 많이 나온 나라를 이 여행의 나라로
  const placed = items.filter((i) => i.lat != null && i.lng != null)
  const iso = await Promise.all(placed.map((i) => countryOf(i.lat!, i.lng!)))
  const count = new Map<string, number>()
  iso.forEach((c) => c && count.set(c, (count.get(c) ?? 0) + 1))
  const main = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  const unsure: string[] = []
  if (main) {
    const ok = new Set([main, 'KR']) // 한국 출발·도착 공항은 정상
    for (let i = 0; i < placed.length; i++) {
      const it = placed[i]
      if (!iso[i] || ok.has(iso[i]!)) continue
      const again = await lookup(it)
      const c2 = again ? await countryOf(again.lat, again.lng) : null
      if (again && (!c2 || ok.has(c2))) Object.assign(it, again)
      else {
        delete it.lat
        delete it.lng
        unsure.push(it.place ?? it.title)
      }
    }
  }
  return { trip: out, unsure }
}

/** 일정 하나의 위치 찾기 (편집할 때). 여행의 다른 장소들 둘레에서만 찾는다 */
export async function locateOne(it: AiItem, t: AiTrip): Promise<{ lat: number; lng: number } | null> {
  const q = it.local ?? it.place
  if (!q || (it.place && !it.local && GENERIC.test(it.place.trim()))) return null
  const c = median(t.days.flatMap((d) => d.items).filter((i) => i.lat != null && i.type !== '이동'))
  const box: Box | undefined = c ? [c.lng - 2.2, c.lat + 1.8, c.lng + 2.2, c.lat - 1.8] : undefined
  const p = (await find(q, box)) ?? (it.place && it.place !== q ? await find(it.place, box) : null)
  if (!p) return null
  const home = c ? await countryOf(c.lat, c.lng) : null
  const here = await countryOf(p.lat, p.lng)
  return home && here && here !== home && here !== 'KR' ? null : p
}
