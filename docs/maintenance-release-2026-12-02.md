# 교수자 화면 정리·자동 백업 — 2026-12-02

운영 release: `20261202-18`.

- 교수자·관리자 공용 학생 목록에서 학과 통계 및 역량 필터·정렬 메뉴 제거.
- 이름·학번 검색, 최근 저장순, 상세·편집, Excel 출력 유지.
- `career-note-backup.timer` 활성화. 매일 UTC 18:00 + 최대 5분 지연(한국시간 다음 날 03:00~03:05). 서버 재시작 시 누락 일정 실행.
- root 전용 `/var/backups/career-note`에 JSON과 SHA-256 저장. 디렉터리 700, 파일은 077 umask로 생성. 자동 삭제 없음. 원본 DB 읽기 전용 트랜잭션 사용.
- 초기 백업 235,895 bytes. 사용자22, Google 연결21, 최신 기록16, 과거 제출13 등 12개 테이블.
- `verify_backup.py`: 체크섬 확인 후 PostgreSQL 세션 전용 임시 테이블에 자료 삽입·JSON 내용 대조, 마지막에 rollback. NOT NULL JSON 열의 JSON null은 SQL NULL로 바꾸지 않도록 처리.

## 검증

- 자동 테스트122개 및 HTTP 운영 빌드 통과.
- 운영 체험 화면 PC1440/모바일390: 제거된 메뉴 없음, 이름 검색/검색 결과 없음, 학생 상세·편집 진입 표시 확인.
- 임시 테이블 복원 내용12개 테이블 일치. 원본 테이블에 INSERT/UPDATE/DELETE 없음.
- 실제 systemd 백업 서비스 최초 실행 `Result=success`, `ExecMainStatus=0`. 타이머 enabled/active. 다음 실행 2026-12-03 03:04:37 KST.

## 범위·한계

이번 백업은 같은 AWS 서버의 논리 데이터 사본이다. 서버 전체 손실에 대비한 외부 보관, 전체 스키마·권한·인덱스 재생성 및 새 DB로 서비스 복구까지의 재해 복구 시험은 포함하지 않는다. nullable JSON의 SQL NULL과 JSON null 구분은 기존 JSON 형식에서 보존되지 않으므로, 이 검사는 JSON 내용과 열 타입 복원 검사이지 완전한 DB 복구 보장이 아니다. 실제 휴대폰·실계정 교수자 재로그인은 미실행.

## 운영·복구

최근 파일 검사는 환경파일이 적용된 root 실행 환경에서 `python server/verify_backup.py`로 수행한다. 데이터·DB 주소는 로그에 출력하지 않는다. 화면 롤백은 `current`를 `20261202-17`로 변경 후 서비스 재시작. 자동 백업 중단은 `systemctl disable --now career-note-backup.timer`. 백업 파일 삭제나 운영 데이터 복원은 별도 대상 확인 후 수행한다. 화면 롤백 후에도 이전 릴리스의 `server/backup.py`가 존재해 백업 일정은 유지된다.
