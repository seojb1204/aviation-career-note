# 기간 막대형 타임라인 구현·검증 — 2026-12-01

## 범위
사용자의 최신 명세에 따라 PC/모바일 공통 기간 막대형 그래프를 구현했다. 운영 배포, DB 변경, GitHub 푸시는 하지 않았다. 기존 로컬 미커밋 변경을 보존하고 변경 전 그래프 관련 파일을 artifacts/timeline-before에 복사했다. 별도 AGENTS.md 파일은 검색에서 발견되지 않아 대화로 제공된 프로젝트 지침을 따랐다.

## 주요 파일
- src/CareerTimeline.tsx: 화면 너비 관찰, SVG, 선택 상세, 기간/분류 필터, 확대 창, 터치 핀치·이동·클릭 억제, 키보드 확대/이동.
- src/careerFlow.ts: 실제 UTC 날짜 위치·기간, 행 충돌 회피, 그룹 순서, 줌 중심과 이동 범위 계산.
- src/Charts.tsx: 기존 Radar 유지, Timeline을 새 컴포넌트로 재내보내기.
- src/style.css: 그래프 영역의 touch-action:pan-y, 범례·선택·상세 스타일. 페이지 전체의 확대는 차단하지 않음.
- src/UsageGuide.tsx: 상세 사용법만 업데이트.
- tests/career-flow.test.ts: 최신 요구에 따른 배치·기간·예외·확대 중심 테스트. 이전 시안의 높이 450px 제한 검사는 '항목이 많으면 높이를 늘린다'는 최신 요구로 대체. 기록 누락/겹침 검증은 유지·확장.

## 동작
전체 기록을 날짜 비율 그대로 표시하고 24건 페이지 분할·고정 1100px 폭을 제거했다. 파란 학력이 아래, 초록 경력·보라 활동이 위, 단일 시점은 주황 점이다. 서로 겹치는 기록뿐 아니라 최소 44px 선택 영역도 서로 겹치지 않도록 행을 나눈다. 막대 폭은 늘리지 않으며 0일 활동은 같은 날짜의 수직선으로 표현한다. 긴 이름은 공간에 따라 생략하고 선택 상세에는 원문을 표시한다.

전체 보기=배율1 및 offset0. 최소 배율1, 최대 min(64, max(4, 전체표시일수/7)). 핀치는 시작 중점의 날짜를 유지하며 중점 이동도 반영하고, 범위 끝에서는 경계로 제한한다. 확대 시 한 손가락 가로 이동, 수직 움직임은 브라우저 페이지 스크롤에 맡긴다. 제스처 종료 후 400ms 클릭 억제. 화면 폭 변경은 새 너비로 전체 보기 복귀. 진행 중 종료는 기존 career.asOf 또는 today 기준이며 원본 데이터는 수정하지 않는다. 잘못된 날짜는 임의 보정하지 않고 제외 건수를 표시한다.

## 실행한 검증
- npm test: 113/113 통과.
- VITE_API_MODE=http npm run build: 성공. 기존 Excel 번들 크기 경고 남음.
- git diff --check: 통과.
- artifacts/duration-check.mjs: Chrome headless 1440×1000,390×1000,360×1000. 전체기간·범위·항목 선택·높이 고정·페이지 넘침 없음. 0건/1건/동일기간35건/1990~2026 간격/1일 및0일 활동 확인.
- 모바일 Chromium CDP Input.dispatchTouchEvent로 실제 브라우저 터치 경로 실행: 두 손가락 확대/축소, 중점 날짜 유지, 최소값 제한, 확대 후 가로 이동, 드래그 후 선택 변화 없음, 위아래 페이지 스크롤, 전체보기, 확대 상태에서 가로 회전(844×390) 후 재계산 통과. body touch-action=auto 확인.
- artifacts/duration-app-check.mjs: 실제 앱 1440×1000,390×844,360×800에서 비교 탭 위치 유지·전체 입력 바로가기·잘못된 학점 거부·전체 저장·새로고침·새 기록·CSV·카드 상세·그래프 상세·교수자 체험 조회 통과, JS 오류0.
- 숫자 비율 테스트의 최초 엄격 동등 비교에서 부동소수점 끝자리 차이가 나와 1e-12 허용 오차로 수정했다. 실제 날짜나 요구사항은 변경하지 않았다.

## 미검증 / 제한
- 실물 iPhone/Android, Safari의 제스처는 미검증. 이번 검증은 Chromium의 터치 에뮬레이션이다.
- 실제 Google 재로그인·운영 DB 쓰기·운영 배포는 이번 범위에서 수행하지 않음. 저장 흐름은 체험 데이터.
- 전체 기간에 맞추면 짧은 활동 폭은 매우 작다. 선택 영역은44px이며 확대/선택 상세로 확인한다. 동일 날짜 기록이 많으면 높이가 커지는 것은 누락·겹침 방지를 위한 의도된 동작.
- 이번 코드와 기존 파일은 로컬에 있으며 GitHub/Notion의 앞선 저장 상태 및 AWS release7은 변경하지 않았다.

## 캡처
artifacts/duration-1440.png, duration-390.png, duration-360.png, duration-390-zoom.png, duration-360-zoom.png. 전체 앱은 artifacts/duration-app-1440-dashboard.png, duration-app-390-dashboard.png, duration-app-360-dashboard.png. 원본 검증 결과는 artifacts/duration-browser-results.json와 artifacts/duration-app-browser-results.json.
