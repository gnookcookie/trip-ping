/**
 * 일정 공유 링크: 일정을 압축해서 주소의 # 뒤에 담는다.
 * # 뒤는 서버로 보내지지 않으므로 일정은 폰과 대화방에만 있다.
 */
import type { SharedTrip } from './store'

const b64url = (buf: ArrayBuffer) => {
  let s = ''
  const b = new Uint8Array(buf)
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i])
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const unb64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** 공유할 때 필요 없는 값(내부 ID)은 뺀다 */
function slim(t: SharedTrip): SharedTrip {
  return { ...t, days: t.days.map((d) => ({ ...d, items: d.items.map(({ id: _id, ...it }) => it) })) }
}

export async function pack(t: SharedTrip): Promise<string> {
  const stream = new Blob([JSON.stringify(slim(t))]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  return b64url(await new Response(stream).arrayBuffer())
}

export async function unpack(s: string): Promise<SharedTrip> {
  const stream = new Blob([unb64url(s)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return JSON.parse(await new Response(stream).text()) as SharedTrip
}

export async function shareUrl(t: SharedTrip) {
  return `${location.origin}${location.pathname}#t=${await pack(t)}`
}

/** 지금 주소에 공유된 일정이 있으면 읽고, 주소창은 깨끗하게 */
export async function readSharedFromUrl(): Promise<SharedTrip | null> {
  const m = location.hash.match(/[#&]t=([\w-]+)/)
  if (!m) return null
  try {
    const t = await unpack(m[1])
    history.replaceState(null, '', location.pathname + location.search)
    return t
  } catch {
    return null
  }
}
