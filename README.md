최신 운영: AWS release8b — [모바일·자동 임시저장·QR 배포 보고](docs/mobile-drafts-release-2026-12-01.md) / [이전 사이트 이관 계획](docs/legacy-migration-plan-2026-12-01.md).

# 커리어노트

항공서비스학과 학생의 커리어 기록을 관리하고 담당 교수자가 최신 저장본을 조회하는 서비스.

- 운영 주소: https://career-note.freeddns.org
- 기획·결정 원본: https://app.notion.com/p/42803e4361a18179919cc7041555a3be
- 현재 배포: AWS release `20261201-7` (2026-12-01). 서버 FastAPI / DB Neon PostgreSQL / Google 로그인.
- 학생은 기록을 저장하면 됩니다. 같은 학과의 활성 교수자·관리자가 최신 저장본을 조회합니다. 기존 제출본은 과거 자료로 보존합니다.
- 로그인 없이 체험하기는 별도 브라우저 로컬 데이터입니다.

## 로컬 실행 및 검사

Node.js 24 권장.

```sh
npm ci
npm run dev
npm test
npm run build
```

HTTP API용 배포 빌드: PowerShell에서 `$env:VITE_API_MODE='http'; npm run build`. 개발 서버 자체는 Python API를 대신하지 않습니다. AWS에서는 Nginx가 API와 Google 인증 요청을 FastAPI로 전달합니다. 기존 Supabase 경로는 이전 호환용으로 남아 있습니다.

서버 의존성은 `server/requirements.lock.txt`에 고정합니다. 설정값은 환경변수로만 전달하고 `.env`, Google 비밀키, DB 연결문자열, SSH 키, DB 백업은 저장소에 올리지 않습니다.

## 주요 기능

- Google 로그인 및 신규 학생 등록, 같은 계정으로 기록 유지
- 기본정보·전체 기록 입력/수정, 표 붙여넣기, 개별 추가·수정·삭제
- 커리어 흐름, 분야별 카드, 교수자 목표/합격자 평균 비교
- 담당 학과 학생 최신 기록·통계·필터·내보내기, 관리자 계정 관리
- 과거 제출본 및 평가 기준 버전 보존, 최소 변경 로그
- PDF 인쇄, Word/Excel, CSV/JSON 내보내기

## 현재 상태와 다음 작업

- 프런트엔드/DB 자동 테스트 110개 통과. 배포 주소 PC 1440px·모바일 390/360px 체험 흐름 검증 완료.
- Google 학생·관리자 실제 로그인 및 저장→조회는 AWS 이전 단계에서 확인했습니다. 이후 UI 변경 검증은 체험 데이터로 수행했습니다.
- **추가 그래프 재설계는 검토 중입니다.** PC/모바일 모두 위아래 배치, 기간 막대는 축 위, 전체 기간 맞춤이라는 선택 방향이 있으나 최종 운영 구현·배포는 아직 하지 않았습니다.
- 기존 Sites 최종 전환·원본 추가 변경분 대조 및 일일 백업 활성화는 별도 미완료입니다.

[현재 프로젝트 상태](docs/project-current-state.md) · [최신 UI 배포 검증](docs/ui-flow-release-2026-12-01.md) · [AWS 이전 기록](docs/aws-migration-2026-12-01.md) · [미배포 그래프 시안](docs/design-preview/README.md)

과거 릴리스 문서에는 당시 제출·로그인·서버 상태가 남아 있습니다. 현재 동작은 위 최신 상태와 실제 코드가 우선합니다.
