# 최신 상태 — AWS release10 / 기존 주소 자동 이동·미입력0 통일

기존 주소는 안내 후3초 자동 이동, 이전 DB 저장 차단 및 마지막 자료 대조 완료. 학생·교수자 역량 수치 미입력은0, 경험 없음 체크 제거, 부분 입력 그래프 표시. [전환·배포·검증 보고](cutover-zero-release-2026-12-01.md).

## 이전 상태 — AWS release9 / 기존 자료 이관 완료

2026-12-01 기존 계정·Google 연결·작성본·과거 제출본 실제 이관 완료. 현재 계정22개, 작성본16개, 과거 제출본13개. [이관 결과·검증·제약](legacy-migration-completed-2026-12-01.md). 아래 이전 배포 기록의 미이관 설명은 이 결과로 대체한다.

## 이전 배포 기록 — AWS release8b

모바일 입력·개인 자동 임시저장·QR 공유 개선 배포. 목표 요약은 아래 유지. [배포 보고](mobile-drafts-release-2026-12-01.md), [이전 자료 이관 계획](legacy-migration-plan-2026-12-01.md). 이전 사이트 추가 작성본·제출본은 아직 미이관.

---

# 현재 프로젝트 상태 — 2026-12-01

현재 배포 release7과 후속 디자인 검토를 구분한다. 최신 요약은 루트 README, 기획 원본은 Notion: https://app.notion.com/p/42803e4361a18179919cc7041555a3be

## 운영 구조
- AWS Lightsail → Nginx HTTPS → 정적 React 화면 + localhost FastAPI
- Google OAuth → 서버 세션 → Neon PostgreSQL의 학생/교수자/관리자 접근 검사
- 학생 저장 → 담당 학과 교수자 최신 조회. 이전 제출본은 독립 보존.
- DB 스키마/권한은 db 및 server SQL, API는 server/app.py, 프런트는 src.
- 백업 코드와 timer 파일은 준비 상태이며 운영 활성화 여부를 완료로 주장하지 않는다.

## 저장 시점의 검증
기존 release7 검증: npm test 110개, 빌드, PC/모바일 체험 저장·조회·수정·삭제. 자세한 시나리오와 한계는 ui-flow-release-2026-12-01.md 참고.

## 디자인 미완료
PC·모바일 축 위/아래 사건 배치 및 기간 막대 축 위 배치는 후속 시안이다. docs/design-preview는 별도 예시이며 운영 빌드에 포함되지 않는다. 현재 운영그래프는 src/Charts.tsx와 src/careerFlow.ts의 release7 구성이다.

## 문서 읽기 순서
README → 이 문서 → 최신 UI 배포 보고 → AWS 이전 보고. 과거 docs/status.md·architecture.md·student-guide.md·admin-guide.md 등은 초기 Supabase/제출 중심 설계 기록을 포함하므로 현재 운영 상태와 혼동하지 않는다.

## 보안과 보관
GitHub는 코드·개발 명세·테스트·선택 시안 파일을 관리한다. 개인별 실제 기록·DB 덤프·인증 비밀값은 포함하지 않는다. 기존 저장소의 이력을 보존하고 강제 푸시하지 않는다.
