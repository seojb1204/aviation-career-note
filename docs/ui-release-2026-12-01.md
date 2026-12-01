# 커리어노트 A2·B2·C2 UI 배포

## 반영
- A2: 전체 입력·수정 영역에 연한 파랑 제목 띠, 24px/모바일 22px 굵은 제목, 명확한 영역 경계.
- B2: 대시보드 오른쪽 아래 새 기록 쓰기·전체 입력·수정·내보내기 플로팅 카드. 다른 메뉴에는 표시하지 않음.
- C2: 성장 그래프로 이름 변경, 얇은 기간 막대·짧은 행 간격·교대 배경. 겹치는 기록은 별도 행, 모바일은 최근 날짜부터 표시. 모든 기록의 상세 접근 유지.
- 반복 인사·소개·건수·행수 안내 제거, 필요한 설명은 이용안내에 통합.
- 문서 가져오기 제거. 표 붙여넣기·전체 저장·기존 기록 유지.
- 바로가기 클릭 시 팝업 헤더 높이를 계산해 제목이 가려지지 않게 이동.
- 교수자 목표/합격자 평균의 제목·탭·그래프·표 좌표와 크기 고정.
- 역량 비교 메뉴·화면과 기간별 성장 비교 제거.
- 모바일 입력표는 가로 스크롤 대신 세로 필드로 배치.

## 주요 변경 파일
src/App.tsx, CareerEditor.tsx, Charts.tsx, style.css, Forms.tsx, AdminMembers.tsx, CurrentStudents.tsx, UsageGuide.tsx.
tests/career-editor-ui.test.ts: 사용자가 제거 승인한 문서 가져오기 검사를 제거 여부 검사로 변경. 표 오류 보존·닫기 확인·저장 검사는 유지.

## 검증
- npm test: 108/108 통과.
- VITE_API_MODE=http npm run build: 타입 검사와 운영 빌드 통과. 기존 Excel 번들 크기 경고 남음.
- git diff --check: 통과.
- 실제 Chrome headless에서 로컬 및 배포 주소 각각 1440×1000, 390×844, 360×800 검증.
- 비교 탭 전환 전후 제목·탭·SVG·표·첫/끝 행의 문서 좌표와 크기 일치.
- 학력·자격증·학내외 활동·기본정보 바로가기 제목 가림 없음.
- 본문 가로 넘침 없음, 대시보드 밖 플로팅 버튼 없음, 문서 가져오기·역량 비교·기간 비교 제거 확인.
- 4.6 학점 거부, 4.2 전체 저장, 새로고침 후 유지.
- 새 자격 기록 추가, 개인 CSV 다운로드, 교수자 체험에서 새 기록 조회.
- 브라우저 JS 오류 0건.
- 저장/조회는 격리된 브라우저 체험 데이터로 검증. 이번 UI 배포에서 실제 Google 계정 로그인·운영 DB 쓰기 재검증은 하지 않음. 모바일은 화면 크기 에뮬레이션이며 실제 휴대폰 조작 검증은 아님.
- 결과: artifacts/ui-browser-results.json, artifacts/ui-tests.log, artifacts/ui-*-dashboard.png, artifacts/ui-*-editor.png. 자동 브라우저 시나리오: artifacts/ui-check.mjs.

## 배포와 복구
- 주소: https://career-note.freeddns.org
- AWS career-note-prod: /opt/career-note/releases/20261201-6.
- 이전 release5를 복사한 다음 새 dist를 적용하고 current 링크를 원자적으로 교체. 백엔드 재시작 없이 정적 화면만 교체.
- 서버 /api/health status=ok, career-note 서비스 active 확인.
- DB, 로그인 비밀키, 권한, 요금 변경 없음. 기존 기록과 과거 제출본 유지.
- dist/index.html SHA256: c40892df145b1e6e05e8e30d8a9634238474195fcd99199146c74482c4970b06.
- 복구: current 링크를 /opt/career-note/releases/20261201-5로 원자 교체. DB 복구 불필요. 이전 정적 자산도 보존하여 배포 전 열린 화면의 파일 요청 유지.
- 기존 작업 트리 변경은 보존. 이번 턴에서 Git 커밋·푸시는 하지 않음.
