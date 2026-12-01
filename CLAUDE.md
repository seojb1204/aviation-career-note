# 커리어노트 검토 안내

이 저장소는 공개 코드입니다. 실제 학생 자료, 환경변수, 접속키, 운영 DB 백업은 저장소에 없습니다. 기획·결정 원본은 [Notion](https://app.notion.com/p/42803e4361a18179919cc7041555a3be), 코드·테스트 원본은 이 저장소입니다.

## 검토 목적

코드 구조와 학생·교수자·관리자 사용자 흐름을 독립적으로 검토해 주세요. 변경은 먼저 제안으로 작성하고, 운영 서버·DB·GitHub에 직접 쓰지 마세요. 최신 구조는 [검토 브리프](docs/claude-review-brief.md)를 읽고 실제 코드와 대조하세요. 과거 release 문서는 당시 상태 기록이므로 현재 구현의 증거로 단독 사용하지 마세요.

## 우선 확인할 경로

- `src/HttpAccountGate.tsx`, `server/app.py`: Google 로그인·세션·API
- `src/App.tsx`, `src/CurrentStudents.tsx`, `src/StudentCareerView.tsx`: 학생·교수자·관리자 화면
- `src/CareerEditor.tsx`, `src/Forms.tsx`: 새 기록·전체 편집·평가 기준
- `src/backend.ts`, `src/httpBackend.ts`: 클라이언트 데이터 흐름
- `src/exports.ts`: PDF·Word·Excel 연계
- `db/schema.sql`, `db/current-students.sql`, `db/staff-edit.sql`: DB 권한·최신 기록·교수자 편집
- `tests/`, `server/test_api.py`: 검증 범위

## 검토 결과 형식

1. 실제 동작을 확인한 근거(파일·함수·조건)와 가정을 구분
2. 학생과 교수자의 첫 로그인→기록 저장→교수자 조회→수정→내보내기 흐름
3. 권한 우회, 데이터 유실, 동시 저장, 내보내기 오류, 모바일 사용성 위험을 중요도순으로 정리
4. 각 지적마다 재현 절차·영향·최소 수정안·필요한 테스트 제시
5. 계획 중인 교수자 첫 화면의 ‘학과 통계 보기’·‘역량 필터 · 정렬’ 제거가 검색·정렬·Excel에 미치는 영향 검토

실제 사이트를 볼 때는 [운영 주소](https://career-note.freeddns.org/)의 체험 모드만 사용하세요. 체험 데이터 검증과 실제 사용자 로그인 검증을 구분하세요.
