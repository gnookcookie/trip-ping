import type { Kind } from '../types'

/** 일정 종류별 파스텔 색 (배경 / 진한 글자색) */
export const KIND_COLOR: Record<Kind, { bg: string; ink: string }> = {
  식사: { bg: '#FFF3C4', ink: '#7A5B00' },
  관광: { bg: '#DDEBFF', ink: '#2442B8' },
  이동: { bg: '#EAE3FF', ink: '#5B3DB5' },
  쇼핑: { bg: '#FFE1D3', ink: '#9A3412' },
  온천: { bg: '#D9F4E6', ink: '#166534' },
  숙소: { bg: '#E8ECF4', ink: '#374151' },
}
