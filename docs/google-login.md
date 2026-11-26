# Google 로그인과 자동 학생 가입

## 구현

- Google 제공자를 사용하는 Supabase OAuth 로그인. PKCE와 `detectSessionInUrl`로 SDK가 인증 코드를 한 번 교환합니다.
- 복귀 주소는 현재 사이트의 루트로 고정합니다. `next`나 외부 URL 입력은 리다이렉트에 사용하지 않습니다.
- 취소·만료·연결 오류는 한국어 안내로 표시하고, 코드·오류 원문·토큰은 주소에서 제거합니다. Google 비밀 키는 프론트엔드에 넣지 않습니다.
- 로그인 후 `getUser()`로 확인한 사용자만 본인 소속을 읽습니다. 소속이 없을 때만 인자 없는 `career_enroll_google_student` RPC를 호출합니다.
- 서버는 `auth.uid()`, 인증된 이메일과 실제 Google identity를 검사합니다. 변경 가능한 user_metadata의 provider/role은 신뢰하지 않습니다.
- 신규 계정만 기본 학과에 student로 등록합니다. 등록 중복은 한 건으로 처리하고, 기존 교수자·중지 계정·기존 소속은 수정하지 않습니다.
- 기본 학과는 비공개 `career_private.enrollment_settings`에 보관됩니다. 공개 가입은 현재 기존의 유일한 학과 `항공서비스학과 (테스트)`로 연결됩니다. 다른 학과를 추가할 때는 명시적 학과 가입 정책이 필요합니다.
- 작성본 소유권·동의 제출본·과거 기준 유지 규칙은 기존 RLS/RPC를 그대로 적용합니다. Google 로그인 자체를 교수자 권한으로 사용하지 않습니다.

## 배포 설정

전용 프로젝트: `nqnlyuxvfaulgcsdkdup` (서울, Free).

- 현재 Google 제공자 활성화와 Google 인증 서버로의 302 응답을 확인했습니다. Google OAuth Client ID/Secret 및 기존 계정은 이 작업 이전에 설정되어 있었습니다.
- Google 승인된 리다이렉트 URI: `https://nqnlyuxvfaulgcsdkdup.supabase.co/auth/v1/callback`
- Supabase Site URL / Redirect URL: `https://aviation-career-note.whimsicalhake16.chatgpt.site/`
- 로컬 `.env.server-validation`에는 해당 프로젝트 공개 URL·publishable 키만 있습니다. Git 제외 파일입니다.
- 배포 명령: `npm run build -- --mode server-validation`. 서버 환경변수가 없는 일반 빌드는 데모 모드이므로 운영 아카이브와 혼동하지 마세요.
- Google 테스트 모드의 허용 사용자 제한은 Google 콘솔 설정에 따릅니다. 전체 학생 사용 전 Audience와 실제 계정 로그인을 확인하세요.

## 검증과 한계

- 로컬 테스트 61개: OAuth 복귀 주소 고정·취소/만료 처리·토큰 URL 정리, 실제 PostgreSQL 역할 기반 자동 가입/권한 위조/중지 유지, 기존 소유권/제출 불변성 포함.
- 실제 서버: Google 제공자 활성화, OAuth 인증 서버 연결, 비로그인 테이블 5개/RPC 4개 차단 확인.
- 실제 Google 계정의 로그인 완료, 계정별 저장·재로그인·동시 가입은 별도 E2E 검증 대상입니다. 가짜 Auth 계정이나 토큰으로 성공한 것으로 취급하지 않습니다.
- Security Advisors: `enrollment_settings`는 RLS 정책 없이 클라이언트 권한을 모두 회수한 관리자 전용 설정이며, 접근 거부가 의도된 상태입니다. [검사 설명](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).
- 기존 이메일 로그인에는 유출 비밀번호 보호 비활성화 경고가 있습니다. Google 인증에는 앱 비밀번호를 사용하지 않지만, 이메일 로그인 운영 전 [비밀번호 보안 설정](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)을 점검해야 합니다. 기존 계정 호환성 때문에 이메일 로그인은 임의로 제거하지 않았습니다.

## 복구

문제가 있으면 이전 데모 아카이브를 다시 배포합니다. 데이터와 가입된 계정은 삭제하지 않습니다. 신규 가입을 중지하려면 관리자가 등록 RPC의 authenticated 실행 권한을 회수할 수 있습니다. 기존 학생·교수자의 저장/조회 권한은 별도입니다.

공식 문서: https://supabase.com/docs/guides/auth/social-login/auth-google · https://supabase.com/docs/guides/auth/sessions/pkce-flow
