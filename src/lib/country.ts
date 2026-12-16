/**
 * 좌표가 어느 나라인지: 앱에 들어 있는 간단한 국경 지도(public/countries.json, Natural Earth)로 판단.
 * 해안선을 단순하게 해서 바닷가 장소는 '모름(null)'이 나올 수 있다. 모름은 틀린 것으로 보지 않는다.
 */
type Ring = [number, number][]
type Country = { iso: string; polys: Ring[][]; box: [number, number, number, number] }

let cache: Promise<Country[]> | null = null
function load(): Promise<Country[]> {
  cache ??= fetch(`${import.meta.env.BASE_URL}countries.json`)
    .then((r) => r.json() as Promise<[string, Ring[][]][]>)
    .then((list) =>
      list.map(([iso, polys]) => {
        let x0 = 180, y0 = 90, x1 = -180, y1 = -90
        for (const p of polys) for (const [x, y] of p[0]) {
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
        }
        return { iso, polys, box: [x0, y0, x1, y1] as [number, number, number, number] }
      }),
    )
  return cache
}

function inRing(x: number, y: number, ring: Ring) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

/** 나라 코드(JP, KR, US…) 또는 모름(null) */
export async function countryOf(lat: number, lng: number): Promise<string | null> {
  try {
    const list = await load()
    for (const c of list) {
      const [x0, y0, x1, y1] = c.box
      if (lng < x0 || lng > x1 || lat < y0 || lat > y1) continue
      for (const p of c.polys) if (inRing(lng, lat, p[0]) && !p.slice(1).some((h) => inRing(lng, lat, h))) return c.iso
    }
  } catch {
    /* 국경 지도를 못 받으면 확인하지 않는다 */
  }
  return null
}
