# 트립핑 (trip-ping)

내 여행 계획이나 AI가 짠 일정을 넣으면 시간표와 지도 동선으로 보여 주고, 일행에게는 링크 하나로 보내는 여행 앱.

- 주소: https://gnookcookie.github.io/trip-ping/
- 가입·서버 없음. 모든 내용은 각자의 폰에만 저장된다.
- 일정 공유: 일정을 압축해서 링크의 `#` 뒤에 담는다(서버로 전송되지 않음). 고치면 링크를 다시 보낸다.

## 쓰는 법
1. '여행 만들기' → 요청문 복사 → ChatGPT·Gemini·Claude에 내 계획과 함께 붙여 넣기 (또는 조건만 적고 'AI가 짜 주세요')
2. AI 답을 통째로 붙여 넣고 저장
3. 정보 탭 → '일행에게 일정 링크 보내기'

## 구조
- `src/lib/aiTrip.ts`: AI 형식 ↔ 앱 형식. 형식 설명은 `docs/AI_PROMPT.md`, 요청문은 `src/lib/prompts.ts`
- `src/lib/store.ts`: 이 폰 저장소(일정, 체크리스트, 지출, 메모)
- `src/lib/share.ts`: 공유 링크 만들기·읽기
- `src/lib/geocode.ts`, `src/lib/country.ts`: 좌표가 없는 장소 찾기(OpenStreetMap), 다른 나라에 찍힌 좌표 걸러내기(`public/countries.json`, Natural Earth)
- 지도: OpenFreeMap + MapLibre (키 필요 없음)
- 미리보기 시각: `?now=2026-02-21T13:00`
- `main`에 올리면 GitHub Actions가 빌드해서 GitHub Pages에 배포
