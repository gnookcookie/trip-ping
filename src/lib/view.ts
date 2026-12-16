import type { Day, Trip, TripEvent } from '../types'

/** 진욱(id 'me')을 고른 폰은 본인 화면, 그 외(아직 안 고른 폰 포함)는 일행 화면 */
export function viewOf(me: string | null): 'owner' | 'group' {
  return me === 'me' ? 'owner' : 'group'
}

export function visibleDays(trip: Trip, view: 'owner' | 'group'): Day[] {
  const days = view === 'group' ? trip.days.filter((d) => d.day >= trip.groupFromDay) : trip.days
  return days.map((d) => ({
    ...d,
    label: view === 'group' ? d.day - trip.groupFromDay + 1 : d.day,
    events: d.events.filter((e: TripEvent) => (view === 'group' ? e.who !== 'owner' : true)),
  }))
}
