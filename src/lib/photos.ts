/**
 * 사진: src/photos/user 에 올린 사진만 쓴다 (구글 지도에서 고른 그 장소 사진).
 * 파일 이름은 일정 ID(예: d3-05) 또는 날짜 대표 사진(day-3).
 */
const user = import.meta.glob('../photos/user/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

export interface Photo {
  src: string
}

const stem = (path: string) => path.split('/').pop()!.replace(/\.[^.]+$/, '')
const userMap = new Map(Object.entries(user).map(([p, u]) => [stem(p), u]))

export function photoFor(id: string | undefined): Photo | undefined {
  if (!id) return undefined
  const u = userMap.get(id)
  return u ? { src: u } : undefined
}
