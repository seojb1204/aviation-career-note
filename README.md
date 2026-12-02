최신 운영: AWS release18 — [화면 정리·자동 백업 검증](docs/maintenance-release-2026-12-02.md) / [기획·결정 문서](https://app.notion.com/p/42803e4361a18179919cc7041555a3be).

# 커리어노트

항공서비스학과 학생의 커리어 기록을 관리하고 담당 교수자가 최신 저장본을 조회하는 서비스.

- 운영 주소: https://career-note.freeddns.org
- 기획·결정 원본: https://app.notion.com/p/42803e4361a18179919cc7041555a3be
- 현재 배포: AWS release `20261202-18` (2026-12-02). 서버 FastAPI / DB Neon PostgreSQL / Google 로그인.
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
- 커리어 흐름, 분야별 카드, 단일 목표치 대비 비교
- 담당 학과 학생 최신 기록 조회·편집·Excel 2시트 내보내기, 관리자 계정 관리
- 과거 제출본 및 평가 기준 버전 보존, 최소 변경 로그
- PDF 인쇄, Word/Excel, CSV/JSON 내보내기

## 현재 상태와 다음 작업

- 프런트엔드/DB 자동 테스트 119개 통과. 목표치 단일화 후 배포 주소 PC 1440px·모바일 390px 체험 화면에서 이전 비교 탭 제거를 확인했습니다.
- Google 학생·관리자 실제 로그인 및 저장→조회는 AWS 이전 단계에서 확인했습니다. 이후 UI 변경 검증은 체험 데이터로 수행했습니다.
- 교수자·관리자 학과 통계 및 역량 필터·정렬 제거 완료. 자동 테스트122개 및 운영 PC·모바일 체험 검증 통과. 자동 백업과 임시 테이블 복원 검사 완료. [백업 범위·한계](docs/maintenance-release-2026-12-02.md).

[현재 프로젝트 상태](docs/project-current-state.md) · [최신 UI 배포 검증](docs/ui-flow-release-2026-12-01.md) · [AWS 이전 기록](docs/aws-migration-2026-12-01.md) · [미배포 그래프 시안](docs/design-preview/README.md)

과거 릴리스 문서에는 당시 제출·로그인·서버 상태가 남아 있습니다. 현재 동작은 위 최신 상태와 실제 코드가 우선합니다.
