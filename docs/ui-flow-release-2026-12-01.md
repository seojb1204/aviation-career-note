# 커리어 흐름·카드 1번 통합 배포 — 2026-12-01

## 구현
- src/Charts.tsx, src/careerFlow.ts: 하단 단일 연도축, 기간 막대·취득일 점, 아이콘과 제목. 겹치는 이름은 층과 좌우 공간에 분산하고 연결선으로 날짜 연결. 높이는 점수 의미 없음. 전체/1년/3년·분류 필터, 최근 위치로 이동, 확대/Escape. 24건씩 표시하며 최신 페이지를 기본으로 열고 이전 기록 탐색 가능.
- src/CareerCards.tsx: PC 2열·모바일 1열의 분야별 카드, 최신 2건 요약과 더보기. 상세에서 기존 수정·삭제로 연결. 학력 구분 및 추가 수상·교육 기록 보존.
- src/App.tsx: 대시보드 프로필→흐름→카드→취업 준비 현황. 중복 숫자 카드와 목표 목록 제거. 성장 그래프 메뉴 제거, 기록 입력·수정 메뉴에서 기존 전체 편집기를 열도록 통합. 이전 제출과 변경 로그, 플로팅 3버튼 유지.
- src/style.css, src/UsageGuide.tsx: 반응형 카드·확대 그래프·설명 정리. 기존 목표/합격자 평균 전환 좌표 유지.

## 검증 결과
- npm test: 110/110 통과. 신규 tests/career-flow.test.ts: 전체 기록·기간 좌표·제목 겹침·빈 기록·같은 날짜 100건 검증.
- VITE_API_MODE=http npm run build: 성공. 기존 Excel 대형 번들 경고 유지.
- git diff --check: 통과.
- Chrome headless 로컬 및 배포 주소에서 1440×1000, 390×844, 360×800 검증: 페이지 가로 넘침 없음, JS 오류 0. 비교 탭 위치 동일, 바로가기 제목 가림 없음, 학점 4.6 거부/4.2 저장·재로딩 유지, 새 기록, CSV, 교수자 체험 조회, 카드 상세·그래프 확대/닫기 정상.
- 배포 주소 모바일 체험: 활동 더보기→상세→이 기록 수정→삭제→삭제 확인 성공. 브라우저 체험 데이터에만 적용.
- 초기 시나리오의 숨김 인쇄 그래프 선택 및 잘못된 .entry-row 선택자 실패는 테스트 선택자 수정 후 통과. 실제 UI 문제인 그래프 과도한 높이·중복 점수 표기는 수정 후 재검증.
- artifacts/ui-check.mjs, artifacts/flow-detail-check.mjs, artifacts/ui-browser-results.json, artifacts/flow-tests.log와 화면 캡처 보관.

## 배포 / 복구
- https://career-note.freeddns.org
- AWS release /opt/career-note/releases/20261201-7. 이전 release6 전체 보존 후 정적 dist 적용 및 current 링크 원자 교체. 백엔드 재시작 없음.
- 서버 health ok, career-note active. 로컬·서버 index SHA256 일치: fb044aaae2a0dd06c3689961cb81d2f7df2e5a252dbcefe2384f5460da842a24.
- 복구: current 링크를 /opt/career-note/releases/20261201-6으로 원자 교체. DB 변경·추가 비용 없음.
- 이번 검증은 체험 데이터. 실제 Google 재로그인·운영 DB 쓰기는 재실행하지 않음. 모바일은 화면 크기 에뮬레이션이며 실물 휴대폰 아님. 최종 가독성 평가는 사용자 확인 필요.
- 이전 Sites 최종 전환 및 별도 보류된 일일 백업은 이번 화면 배포 범위 밖. Git 커밋/푸시 미실행, 기존 미커밋 변경 보존.
