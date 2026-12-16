/** AI에게 붙여 넣을 요청문. docs/AI_PROMPT.md 와 같은 내용 */

const FORMAT = "[형식]\n{\n  \"title\": \"여행 이름\",\n  \"city\": \"대표 도시 이름 (지도 검색용, 예: 후쿠오카)\",\n  \"currency\": \"JPY | USD | KRW | EUR | TWD | THB 중 하나\",\n  \"members\": [\"이름1\", \"이름2\"],\n  \"days\": [\n    {\n      \"date\": \"YYYY-MM-DD\",\n      \"title\": \"그날을 한 줄로 (예: 아사쿠사 · 오다이바)\",\n      \"stay\": \"그날 밤 숙소 이름 (모르면 생략)\",\n      \"budget\": 1인 예산 숫자 (없으면 생략),\n      \"items\": [\n        {\n          \"time\": \"HH:MM-HH:MM (끝 시각을 모르면 HH:MM, 시간이 없으면 생략)\",\n          \"title\": \"일정 이름\",\n          \"type\": \"식사 | 관광 | 쇼핑 | 온천 | 숙소 | 이동 | 기타\",\n          \"place\": \"장소 이름 (한국어)\",\n          \"local\": \"장소의 현지어 이름 (예: 築地本願寺, Grand Central Terminal)\",\n          \"lat\": 위도 숫자, \"lng\": 경도 숫자 (장소 좌표를 확실히 알 때만),\n          \"by\": \"이동 수단 (type이 이동일 때만, 예: 긴자선 → 아사쿠사선)\",\n          \"cost\": 1인 예상 비용 숫자 (없으면 생략),\n          \"note\": \"메모 (예약 시각, 웨이팅, 주의할 점)\",\n          \"who\": [\"일부 인원만 하는 일정이면 그 사람 이름들 (전원이면 생략)\"],\n          \"options\": [\"후보·대안 장소들 (있으면)\"],\n          \"reserved\": true (예약해 둔 일정이면)\n        }\n      ]\n    }\n  ],\n  \"wishlist\": [\n    { \"category\": \"대체식당 | 카페 | 관광지 | 쇼핑 등\", \"name\": \"장소 이름\", \"local\": \"현지어 이름\" }\n  ]\n}\n\n[규칙]\n- 'A-B(지하철선)'처럼 적힌 이동은 type을 \"이동\"으로, title은 \"A → B\", by에 수단을 넣어.\n- 한 칸에 여러 일정이 적혀 있으면 각각 따로 나눠.\n- 괄호 안의 대안 가게는 options로 넣어.\n- 시간이 거꾸로 적혔거나(예: 23:00~22:50) 겹치면 앞뒤 일정을 보고 자연스럽게 고쳐.\n- 날짜에 맞지 않는 시간표 밖 목록(대체식당, 이자카야 후보 등)은 wishlist로 넣어.\n- 금액은 숫자만, 통화 기호 없이.\n- 사람마다 다른 일정(다른 공항에서 출발, 먼저 귀국 등)은 note가 아니라 반드시 who에 이름을 넣어.\n- place와 local은 지도에서 찾을 수 있는 실제 가게·장소일 때만 넣어. \"오키나와 소바 식당\", \"나하 시내\", \"숙소 근처\"처럼 특정 장소가 아니면 둘 다 생략해.\n- local(현지어 이름)은 확실할 때만 넣고, 모르면 생략해.\n- 여행이 여러 개면 여행마다 JSON을 따로 줘.\n- 모르는 내용은 지어내지 말고 생략해."

export function promptHave(): string {
  return "아래 [내 여행 계획]을 여행 앱에 넣을 수 있는 JSON 한 덩어리로 바꿔 줘.\n설명은 쓰지 말고 JSON만 코드 상자 하나에 담아 줘." + '\n\n' + FORMAT + '\n\n[내 여행 계획]\n(여기에 엑셀 내용, 메모, 문서를 붙여 넣거나 파일을 첨부하세요)'
}

export interface PlanInput {
  city: string
  start: string
  end: string
  members: string
  arrive: string
  leave: string
  stay: string
  styles: string[]
  must: string
  budget: string
}

export function promptPlan(p: PlanInput): string {
  const line = (k: string, v: string) => `- ${k}: ${v || '(정하지 않음)'}`
  return [
    '아래 조건으로 여행 일정을 짜 줘. 웹 검색으로 영업시간, 휴무일, 이동 시간을 꼭 확인해 줘.',
    '결과는 설명 없이, 아래 [형식]과 [규칙]을 그대로 따른 JSON 하나로만 코드 상자에 담아 줘.',
    '',
    line('도시', p.city),
    line('날짜', p.start && p.end ? `${p.start} ~ ${p.end}` : ''),
    line('인원과 이름', p.members),
    line('첫날 도착 시각', p.arrive),
    line('마지막 날 출발 시각', p.leave),
    line('숙소 위치', p.stay),
    line('여행 스타일', p.styles.join(', ')),
    line('꼭 가고 싶은 곳', p.must),
    line('1인 하루 예산', p.budget),
    '',
    '- 이동도 일정으로 넣어 줘 (type "이동", by에 노선이나 수단).',
    '- 식당은 끼니마다 대안 1~2곳을 options로 넣어 줘.',
    '- 확인하지 못한 영업시간이나 휴무는 note에 "출발 전 확인"이라고 적어 줘.',
    '',
    FORMAT,
  ].join('\n')
}
