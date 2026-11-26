import { useState } from "react";
import {
  Plane,
  LayoutDashboard,
  NotebookPen,
  ChartNoAxesCombined,
  History,
  Send,
  Settings,
  Users,
  Download,
  Plus,
  ChevronRight,
  Menu,
  GraduationCap,
  Languages,
  Award,
  Globe,
  HeartHandshake,
  Activity,
  Check,
  Info,
  Search,
  FileText,
  BookOpen,
  RotateCcw,
} from "lucide-react";
import {
  actual,
  achievement,
  categories,
  format,
  submit,
  today,
  type AppState,
  type Entry,
  type Submission,
  type Category,
} from "./domain";
import { loadState, persist, resetDemo } from "./storage";
import { Timeline, Radar } from "./Charts";
import { Modal, EntryForm, ProfileForm, CriteriaForm } from "./Forms";
import { createWord, createExcel, download, exportSnapshots } from "./exports";
import type { Backend, Workspace, Role } from "./backend";
import GrowthComparison from "./GrowthComparison";
import BulkEntry from "./BulkEntry";
import AdminMembers from "./AdminMembers";
import { appendBulk } from "./bulk";
import "./style.css";
const studentNav = [
  ["dashboard", "나의 대시보드", LayoutDashboard],
  ["career", "커리어 기록", NotebookPen],
  ["timeline", "커리어 타임라인", History],
  ["analysis", "역량 비교", ChartNoAxesCombined],
  ["submissions", "제출 및 성장 기록", Send],
] as const;
const teacherNav = [
  ["teacher", "학생 현황", Users],
  ["criteria", "평가 기준 관리", Settings],
] as const;
const titles: Record<string, string> = {
  dashboard: "나의 대시보드",
  career: "커리어 기록",
  timeline: "커리어 타임라인",
  analysis: "역량 비교",
  submissions: "제출 및 성장 기록",
  teacher: "학생 현황",
  criteria: "평가 기준 관리",
  guide: "이용 안내",
  accounts: "계정 관리",
};
const icons = [
  GraduationCap,
  Languages,
  Award,
  Activity,
  Globe,
  HeartHandshake,
];
function initialEntry(): Entry {
  return {
    id: crypto.randomUUID(),
    category: "activity",
    title: "",
    organization: "",
    start: today(),
    end: "",
    ongoing: false,
    value: null,
    scale: 4.5,
    subtype: "",
    description: "",
  };
}
export default function App({
  remote,
}: {
  remote?: { backend: Backend; workspace: Workspace; onRefresh: () => void };
} = {}) {
  const [loaded] = useState(() =>
    remote ? { state: remote.workspace.state, error: "" } : loadState(),
  );
  const [state, setState] = useState<AppState>(loaded.state);
  const [page, setPage] = useState(
    remote?.workspace.role === "admin"
      ? "accounts"
      : remote?.workspace.role === "teacher"
        ? "teacher"
        : "dashboard",
  );
  const [role, setRole] = useState<Role>(remote?.workspace.role || "student");
  const [menu, setMenu] = useState(false);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [detail, setDetail] = useState<Entry | null>(null);
  const [error, setError] = useState(loaded.error);
  const [toast, setToast] = useState("");
  const [mode, setMode] = useState<"target" | "accepted">("target");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [exportError, setExportError] = useState("");
  const [semester, setSemester] = useState("2026-2");
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState("");
  const [view, setView] = useState<Submission | null>(null);
  const [compare, setCompare] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const changePage = (p: string) => {
    setPage(p);
    setView(null);
    setMenu(false);
    setSearch("");
    setCategory("all");
  };
  const notify = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(""), 4000);
  };
  const save = async (next: AppState) => {
    if (loaded.error) throw Error(loaded.error);
    const saved = remote
      ? await remote.backend.save(state, next, role)
      : await persist(next, state.revision);
    setState(saved);
    setError("");
  };
  const selectedCareer = view?.career || state.career,
    selectedCriteria = view?.criteria || state.criteria;
  const filtered = state.career.entries.filter(
    (e) =>
      (category === "all" || category === e.category) &&
      `${e.title} ${e.organization}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const latest = state.submissions[0];
  const doExport = async (type: "word" | "excel") => {
    setExporting(true);
    setExportError("");
    try {
      const blob =
        type === "word"
          ? await createWord(selectedCareer, selectedCriteria)
          : await createExcel([
              {
                career: selectedCareer,
                criteria: selectedCriteria,
                ...(view
                  ? {
                      id: view.id,
                      semester: view.semester,
                      submittedAt: view.submittedAt,
                    }
                  : {}),
              },
            ]);
      download(
        blob,
        `커리어노트_${selectedCareer.profile.name}_${view ? view.semester : "작성본"}.${type === "word" ? "docx" : "xlsx"}`,
      );
      notify("파일을 생성했습니다.");
    } catch {
      setExportError("파일을 생성하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setExporting(false);
    }
  };
  const panel = (
    title: string,
    sub: string,
    children: React.ReactNode,
    action?: React.ReactNode,
  ) => (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
  const summary = (
    <div className="stats">
      {selectedCriteria.metrics.slice(0, 6).map((m, i) => {
        const Icon = icons[i];
        const v = actual(selectedCareer, m),
          r = achievement(v, m.target);
        return (
          <div className="stat" key={m.id}>
            <div className="stat-title">
              <span>{m.name}</span>
              <Icon size={19} />
            </div>
            <div className="stat-value">
              {format(v)}
              <span>{m.unit}</span>
            </div>
            <div className="stat-foot">
              {r.percent !== null && r.percent >= 100 ? (
                <span className="good">
                  <Check size={13} />
                  목표 달성
                </span>
              ) : (
                <span>
                  목표 {m.target === null ? "미등록" : format(m.target)}
                </span>
              )}
              <span>{r.percent !== null ? `${format(r.percent)}%` : "—"}</span>
            </div>
            <div className="progress">
              <i style={{ width: `${Math.min(100, r.percent ?? 0)}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
  const comparison = panel(
    "나의 취업 준비 현황",
    "목표를 기준으로 현재 역량을 살펴보세요.",
    <>
      <Radar career={selectedCareer} criteria={selectedCriteria} mode={mode} />
      <div className="notice">
        <Info size={16} />
        <span>
          달성률은 취업 합격 확률이 아닙니다. 합격자 평균은 확보된 자료가 있을
          때만 비교합니다.
        </span>
      </div>
    </>,
    <div className="segmented">
      <button
        className={mode === "target" ? "active" : ""}
        onClick={() => setMode("target")}
      >
        교수자 목표
      </button>
      <button
        className={mode === "accepted" ? "active" : ""}
        onClick={() => setMode("accepted")}
      >
        합격자 평균
      </button>
    </div>,
  );
  const timeline = panel(
    "시간으로 보는 나의 성장",
    "쌓아온 경험이 하나의 커리어가 됩니다.",
    <Timeline career={selectedCareer} onSelect={setDetail} />,
    <span className="pill">{selectedCareer.entries.length}개의 기록</span>,
  );
  const details = (career = selectedCareer) => (
    <div className="record-list">
      {career.entries.length === 0 ? (
        <div className="empty">
          아직 기록이 없습니다. 첫 경험을 추가해 보세요.
        </div>
      ) : (
        career.entries.map((e) => (
          <button key={e.id} className="record" onClick={() => setDetail(e)}>
            <span
              className="record-icon"
              style={{
                background: categories[e.category].color + "18",
                color: categories[e.category].color,
              }}
            >
              <BookOpen size={19} />
            </span>
            <span>
              <strong>{e.title}</strong>
              <small>
                {categories[e.category].label} · {e.organization}
              </small>
            </span>
            <span className="record-date">
              {e.start}
              {categories[e.category].point
                ? ""
                : ` ~ ${e.ongoing ? "현재" : e.end}`}
            </span>
            <ChevronRight size={17} />
          </button>
        ))
      )}
    </div>
  );
  const versionView = view ? (
    <>
      <div className="snapshot-banner">
        <History size={20} />
        <div>
          <strong>
            {view.career.profile.name} · {view.semester.replace("-", "학년도 ")}
            학기 제출본
          </strong>
          <p>
            {new Date(view.submittedAt).toLocaleString("ko-KR")} 제출 · 당시
            평가 기준 적용
          </p>
        </div>
        <button className="button" onClick={() => setExportOpen(true)}>
          <Download size={16} />
          내보내기
        </button>
        <button className="text-button" onClick={() => setView(null)}>
          목록으로
        </button>
      </div>
      {summary}
      {timeline}
      {comparison}
      {panel(
        "제출된 전체 이력",
        "제출 이후 수정한 작성본은 여기에 반영되지 않습니다.",
        details(),
      )}
    </>
  ) : null;
  return (
    <div className="app">
      <aside className={menu ? "sidebar open" : "sidebar"}>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            changePage(role === "student" ? "dashboard" : "teacher");
          }}
        >
          <span className="brand-mark">
            <Plane size={25} />
          </span>
          <span>
            커리어노트<small>항공서비스 커리어 관리</small>
          </span>
        </a>
        <div className="workspace-label">
          {role === "admin"
            ? "관리자 워크스페이스"
            : role === "student"
              ? "학생 워크스페이스"
              : "교수자 워크스페이스"}
        </div>
        <nav>
          {(role === "admin"
            ? [...teacherNav, ["accounts", "계정 관리", Users] as const]
            : role === "student"
              ? studentNav
              : teacherNav
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              className={page === id ? "active" : ""}
              onClick={() => changePage(id)}
            >
              <Icon size={20} />
              {label}
              {page === id && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <Plane size={22} />
            <strong>다음 비행을 준비하는 기록</strong>
            <p>
              오늘의 작은 경험이
              <br />
              내일의 가능성이 됩니다.
            </p>
          </div>
          <button className="guide-button" onClick={() => changePage("guide")}>
            <BookOpen size={18} />
            이용 안내
          </button>
          <div className="user">
            <span className="avatar">{role === "student" ? "하" : "교"}</span>
            <span>
              <strong>
                {role === "student"
                  ? state.career.profile.name || "내 계정"
                  : remote
                    ? role === "admin"
                      ? "관리자"
                      : "교수자"
                    : "교수자 체험"}
              </strong>
              <small>
                {role === "student"
                  ? `${state.career.profile.department} · ${state.career.profile.grade}학년`
                  : "가상 데이터 검토"}
              </small>
            </span>
          </div>
        </div>
      </aside>
      {menu && (
        <button
          className="menu-scrim"
          aria-label="메뉴 닫기"
          onClick={() => setMenu(false)}
        />
      )}
      <div className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu icon-button"
              aria-label="메뉴 열기"
              onClick={() => setMenu(!menu)}
            >
              <Menu size={22} />
            </button>
            <span>워크스페이스</span>
            <ChevronRight size={14} />
            <strong>{titles[page]}</strong>
          </div>
          <div className="topbar-right">
            <span className="demo-tag">가상 데이터</span>
            {!remote && (
              <label className="role-select">
                <span className="sr-only">체험 역할</span>
                <select
                  value={role}
                  onChange={(e) => {
                    const r = e.target.value as "student" | "teacher";
                    setRole(r);
                    changePage(r === "student" ? "dashboard" : "teacher");
                  }}
                >
                  <option value="student">학생 화면</option>
                  <option value="teacher">교수자 화면</option>
                </select>
              </label>
            )}
            {remote && (
              <>
                <span className="small">
                  {role === "admin"
                    ? "관리자"
                    : role === "student"
                      ? "학생"
                      : "교수자"}
                </span>
                <button className="text-button" onClick={remote.onRefresh}>
                  서버 새로고침
                </button>
                <button
                  className="text-button"
                  onClick={async () => {
                    try {
                      await remote.backend.signOut();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  로그아웃
                </button>
              </>
            )}
          </div>
        </header>
        <div className="demo-banner">
          <Info size={15} />
          <span>
            {remote
              ? "서버 저장을 사용하는 가상 데이터 검증 환경입니다. 실제 학생 개인정보는 입력하지 마세요."
              : "가상 데이터 체험 환경입니다. 이 브라우저에만 저장되며, 실제 개인정보를 입력하지 마세요. 서버 계정 연결 준비 중입니다."}
          </span>
        </div>
        <main>
          <div className="page-heading">
            <div>
              <p className="section-kicker">
                {role === "student"
                  ? "나의 가능성을 기록하는 공간"
                  : "학생의 성장을 함께하는 공간"}
              </p>
              <h1>
                {page === "dashboard"
                  ? state.career.profile.name
                    ? `${state.career.profile.name} 님, 오늘도 한 걸음 더.`
                    : "나의 첫 커리어 기록을 시작해 보세요."
                  : titles[page]}
              </h1>
              <p>
                {page === "dashboard"
                  ? "차곡차곡 쌓인 경험을 살펴보고, 다음 목표를 준비해 보세요."
                  : page === "career"
                    ? "나만의 경험과 성장을 빠짐없이 기록하세요."
                    : page === "teacher"
                      ? "학생이 동의하고 제출한 이력만 확인할 수 있습니다."
                      : "기록을 바탕으로 현재를 이해하고 다음 단계를 준비하세요."}
              </p>
            </div>
            {role === "student" && (
              <div className="heading-actions">
                <button className="button" onClick={() => setExportOpen(true)}>
                  <Download size={17} />
                  내보내기
                </button>
                <button className="button" onClick={() => setBulkOpen(true)}>
                  <Plus size={18} />한 번에 추가
                </button>
                <button
                  className="button primary"
                  onClick={() => setEntry(initialEntry())}
                >
                  <Plus size={18} />
                  기록 추가
                </button>
              </div>
            )}
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {page === "accounts" && role === "admin" && remote && (
            <AdminMembers backend={remote.backend} />
          )}
          {page === "dashboard" && (
            <>
              <section className="flight-card">
                <div>
                  <span className="flight-badge">나의 커리어 여정</span>
                  <h2>경험은 기록할수록 선명해집니다.</h2>
                  <p>
                    지금까지 {state.career.entries.length}개의 경험을 쌓았어요.
                    <br />
                    기록을 점검하고 교수자에게 성장한 모습을 공유해 보세요.
                  </p>
                  <button onClick={() => changePage("career")}>
                    내 기록 살펴보기 <ChevronRight size={16} />
                  </button>
                </div>
                <div className="flight-art" aria-hidden="true">
                  <div className="orbit one" />
                  <div className="orbit two" />
                  <div className="orbit three" />
                  <Plane size={60} strokeWidth={1} />
                  <span className="flight-point" />
                  <div className="flight-caption">
                    Your next chapter
                    <br />
                    <strong>starts here.</strong>
                  </div>
                </div>
                <div className="submission-mini">
                  <span>현재 제출 상태</span>
                  <strong>
                    {latest ? "제출본 보관 중" : "아직 제출하지 않았어요"}
                  </strong>
                  <p>
                    {latest
                      ? `${latest.semester}학기 · ${new Date(latest.submittedAt).toLocaleDateString("ko-KR")}`
                      : "이력은 나에게만 공개되어 있어요."}
                  </p>
                  <button
                    className="button"
                    onClick={() => changePage("submissions")}
                  >
                    {latest ? "제출 기록 확인" : "제출 준비하기"}
                  </button>
                </div>
              </section>
              {summary}
              {timeline}
              <div className="dashboard-bottom">
                <div>{comparison}</div>
                {panel(
                  "다음 목표를 찾아보세요",
                  "교수자 목표 기준",
                  <div className="goals">
                    {state.criteria.metrics.map((m) => {
                      const v = actual(state.career, m),
                        a = achievement(v, m.target);
                      return (
                        <div className="goal" key={m.id}>
                          <span
                            className={
                              a.percent !== null && a.percent >= 100
                                ? "goal-check done"
                                : "goal-check"
                            }
                          >
                            {a.percent !== null && a.percent >= 100 ? (
                              <Check size={15} />
                            ) : (
                              <span />
                            )}
                          </span>
                          <div>
                            <strong>{m.name}</strong>
                            <p>
                              {a.percent === null
                                ? a.status
                                : a.percent >= 100
                                  ? "목표를 달성했어요. 꾸준히 관리해 주세요."
                                  : `${format(m.target! - v!)} ${m.unit} 더 준비해 보세요.`}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    <button
                      className="button full"
                      onClick={() => changePage("analysis")}
                    >
                      역량 자세히 보기
                    </button>
                  </div>,
                )}
              </div>
            </>
          )}
          {page === "career" && (
            <>
              {panel(
                "기본 인적사항",
                "가상 정보만 입력해 주세요.",
                <ProfileForm
                  profile={state.career.profile}
                  onSave={async (p) =>
                    save({ ...state, career: { ...state.career, profile: p } })
                  }
                />,
              )}
              {panel(
                "나의 커리어 기록",
                "경험마다 필요한 정보를 다르게 기록할 수 있어요.",
                <>
                  <div className="record-tools">
                    <label className="search-field">
                      <Search size={17} />
                      <input
                        aria-label="기록 검색"
                        placeholder="활동명 또는 기관 검색"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </label>
                    <select
                      aria-label="활동 종류 필터"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      <option value="all">모든 활동</option>
                      {Object.entries(categories).map(([k, c]) => (
                        <option key={k} value={k}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {details({ ...state.career, entries: filtered })}
                  <div className="confirmed">
                    <h3>이력이 없는 항목 확인</h3>
                    <p>
                      아직 입력하지 않은 것과 실제 경험이 없는 것을 구분합니다.
                      해당하는 항목에만 체크하세요.
                    </p>
                    <div>
                      {Object.entries(categories).map(([key, c]) => (
                        <label className="check" key={key}>
                          <input
                            type="checkbox"
                            checked={state.career.confirmed.includes(
                              key as Category,
                            )}
                            onChange={async (e) => {
                              const checked = e.target.checked;
                              try {
                                await save({
                                  ...state,
                                  career: {
                                    ...state.career,
                                    confirmed: checked
                                      ? [
                                          ...state.career.confirmed,
                                          key as Category,
                                        ]
                                      : state.career.confirmed.filter(
                                          (x) => x !== key,
                                        ),
                                  },
                                });
                              } catch (err) {
                                setError((err as Error).message);
                              }
                            }}
                          />
                          {c.label} 입력 확인 완료
                        </label>
                      ))}
                    </div>
                  </div>
                </>,
              )}
            </>
          )}
          {page === "timeline" && (
            <>
              {timeline}
              {panel(
                "상세 활동 이력",
                "기간 막대는 실제 날짜 비율로 표시됩니다. 공모전·수상·교육 이력은 활동 영역에 함께 표시됩니다.",
                details(),
              )}
            </>
          )}
          {page === "analysis" && (
            <>
              {summary}
              {comparison}
              {panel(
                "계산 방식 안내",
                "입력 데이터와 기준을 함께 확인하세요.",
                <div className="prose">
                  <p>
                    달성률 = 실제 수치 ÷ 비교 기준 × 100. 100%를 넘는 값도
                    제한하지 않습니다.
                  </p>
                  <p>
                    외국어는 기본적으로 TOEIC 최고 점수를 사용합니다. 다른
                    시험은 교수자가 별도 평가 항목과 필터를 설정할 수 있습니다.
                  </p>
                  <p>
                    해외 경험은 중복 날짜를 제거한 체류 일수를 월 단위로
                    환산합니다. 학점은 대학별 입력 학점을 4.5 만점으로 환산한
                    단순 평균이며, 현재 가상 데이터 검증용 집계 규칙입니다.
                  </p>
                </div>,
              )}
            </>
          )}
          {page === "submissions" &&
            (view ? (
              versionView
            ) : (
              <>
                {panel(
                  "교수자에게 현재 이력 제출",
                  "전체 이력을 확인하고 공개에 동의한 뒤 제출하세요.",
                  <div className="submit-intro">
                    <div>
                      <h3>작성 중인 이력은 나에게만 보입니다.</h3>
                      <p>
                        제출하면 현재의 모든 커리어 정보와 평가 기준을 함께
                        보관합니다.
                        <br />
                        이후 이력을 수정해도 다시 제출하기 전까지 기존 제출본은
                        바뀌지 않습니다.
                      </p>
                    </div>
                    <button
                      className="button primary"
                      onClick={() => {
                        setConsent(false);
                        setSubmitError("");
                        setRequestId(crypto.randomUUID());
                        setSubmitOpen(true);
                      }}
                    >
                      <Send size={17} />
                      현재 이력 제출
                    </button>
                  </div>,
                )}
                {panel(
                  "제출 및 학기별 성장 기록",
                  `${state.submissions.length}개의 제출본 · 이전 기록은 덮어쓰지 않습니다.`,
                  state.submissions.length ? (
                    <div>
                      {state.submissions.map((s) => (
                        <div className="submission-row" key={s.id}>
                          <span className="record-icon">
                            <FileText size={20} />
                          </span>
                          <div>
                            <strong>
                              {s.semester.replace("-", "학년도 ")}학기
                            </strong>
                            <p>
                              {new Date(s.submittedAt).toLocaleString("ko-KR")}{" "}
                              · {s.career.entries.length}개 이력
                            </p>
                          </div>
                          <button className="button" onClick={() => setView(s)}>
                            제출본 보기
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty">
                      <Send size={28} />
                      <h3>아직 제출한 기록이 없어요.</h3>
                      <p>첫 제출로 학기별 성장 기록을 시작해 보세요.</p>
                    </div>
                  ),
                )}
                {state.submissions.length >= 2 &&
                  panel(
                    "성장 비교",
                    "최신 제출본과 선택한 이전 제출본의 실제 수치를 비교합니다.",
                    <>
                      <select
                        aria-label="비교할 제출본"
                        value={compare}
                        onChange={(e) => setCompare(e.target.value)}
                      >
                        <option value="">이전 제출본 선택</option>
                        {state.submissions.slice(1).map((s) => (
                          <option value={s.id} key={s.id}>
                            {s.semester} ·{" "}
                            {new Date(s.submittedAt).toLocaleString("ko-KR")}
                          </option>
                        ))}
                      </select>
                      {compare && (
                        <table className="growth">
                          <thead>
                            <tr>
                              <th>항목</th>
                              <th>이전 제출본</th>
                              <th>최신 제출본</th>
                            </tr>
                          </thead>
                          <tbody>
                            {latest.criteria.metrics.map((m) => {
                              const prev = state.submissions.find(
                                (s) => s.id === compare,
                              )!;
                              const old = prev.criteria.metrics.find(
                                (x) => x.id === m.id,
                              );
                              return (
                                <tr key={m.id}>
                                  <th>{m.name}</th>
                                  <td>
                                    {old
                                      ? `${format(actual(prev.career, old))} ${old.unit}`
                                      : "당시 항목 없음"}
                                  </td>
                                  <td>
                                    {format(actual(latest.career, m))} {m.unit}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                      <p className="small muted">
                        각 제출 당시의 집계 방식과 단위를 사용합니다. 기준이나
                        집계 방식이 달라진 항목은 단순 증감으로 해석하지 마세요.
                      </p>
                    </>,
                  )}
              </>
            ))}
          {page === "teacher" &&
            (view ? (
              versionView
            ) : (
              <>
                {panel(
                  "제출 학생 현황",
                  "현재 체험 환경의 제출본만 표시됩니다. 미제출 작성본은 이 목록에 포함하지 않습니다.",
                  <>
                    <div className="record-tools">
                      <label className="search-field">
                        <Search size={17} />
                        <input
                          aria-label="학생 검색"
                          placeholder="제출 학생 이름 또는 학번 검색"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                        />
                      </label>
                      <select
                        aria-label="학기 필터"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      >
                        <option value="all">전체 학기</option>
                        {[
                          ...new Set(state.submissions.map((s) => s.semester)),
                        ].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                      <button
                        className="button"
                        disabled={!state.submissions.length || exporting}
                        onClick={async () => {
                          setExporting(true);
                          try {
                            download(
                              await exportSnapshots(state.submissions),
                              "커리어노트_전체제출기록.xlsx",
                            );
                          } catch {
                            setError("Excel 생성에 실패했습니다.");
                          } finally {
                            setExporting(false);
                          }
                        }}
                      >
                        <Download size={16} />
                        전체 제출본 Excel
                      </button>
                    </div>
                    <div className="table-scroll">
                      <table className="students">
                        <thead>
                          <tr>
                            <th>학생</th>
                            <th>학기</th>
                            <th>제출 시각</th>
                            <th>활동</th>
                            <th>열람</th>
                          </tr>
                        </thead>
                        <tbody>
                          {state.submissions
                            .filter(
                              (s) =>
                                (category === "all" ||
                                  category === s.semester) &&
                                `${s.career.profile.name} ${s.studentId}`.includes(
                                  search,
                                ),
                            )
                            .map((s) => (
                              <tr key={s.id}>
                                <td>
                                  <strong>{s.career.profile.name}</strong>
                                  <small>{s.studentId}</small>
                                </td>
                                <td>{s.semester}</td>
                                <td>
                                  {new Date(s.submittedAt).toLocaleString(
                                    "ko-KR",
                                  )}
                                </td>
                                <td>{s.career.entries.length}건</td>
                                <td>
                                  <button
                                    className="text-button"
                                    onClick={() => setView(s)}
                                  >
                                    제출본 열람
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                    {!state.submissions.length && (
                      <div className="empty">
                        <Users size={30} />
                        <h3>아직 제출한 학생이 없습니다.</h3>
                        <p>
                          학생 화면에서 이력을 제출하면 이곳에서 확인할 수
                          있습니다.
                        </p>
                      </div>
                    )}
                  </>,
                )}
                <GrowthComparison submissions={state.submissions} />
                {panel(
                  "전체 역량 현황",
                  "학생별 최신 제출본에 포함된 수치와 당시 기준입니다.",
                  <div className="table-scroll">
                    <table className="students">
                      <thead>
                        <tr>
                          <th>학생</th>
                          {state.criteria.metrics.map((m) => (
                            <th key={m.id}>{m.name}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {state.submissions
                          .filter(
                            (s, i, all) =>
                              all.findIndex(
                                (x) =>
                                  (x.ownerId || x.studentId) ===
                                  (s.ownerId || s.studentId),
                              ) === i,
                          )
                          .map((s) => (
                            <tr key={s.id}>
                              <th>{s.career.profile.name}</th>
                              {state.criteria.metrics.map((m) => {
                                const old = s.criteria.metrics.find(
                                  (x) => x.id === m.id,
                                );
                                return (
                                  <td key={m.id}>
                                    {old
                                      ? `${format(actual(s.career, old))} ${old.unit}`
                                      : "당시 항목 없음"}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>,
                )}
              </>
            ))}
          {page === "criteria" &&
            panel(
              "평가 항목과 비교 기준",
              "전 학년 공통 목표 · 저장 시 새 버전 생성 · 과거 제출본은 당시 기준 유지",
              <CriteriaForm
                key={state.criteria.version}
                criteria={state.criteria}
                onSave={async (c) => {
                  await save({ ...state, criteria: c });
                  notify("평가 기준을 저장했습니다.");
                }}
              />,
            )}
          {page === "guide" &&
            panel(
              "커리어노트 이용 안내",
              "현재 버전은 가상 데이터로 화면과 흐름을 검증하는 환경입니다.",
              <div className="prose">
                <h3>학생</h3>
                <ol>
                  {remote && (
                    <li>
                      Google로 로그인하면 학생 계정이 만들어집니다. 다음에도
                      같은 Google 계정으로 로그인하세요.
                    </li>
                  )}
                  <li>
                    커리어 기록 → 기본 인적사항에서 이름·학번·학과·학년 등을
                    입력하고 저장합니다.
                  </li>
                  <li>
                    기록 추가에서 자격증·어학·봉사·학력 등 종류를 고른 뒤
                    활동명·기관·날짜·점수 등을 입력하고 저장합니다.
                  </li>
                  <li>타임라인과 역량 비교에서 입력 결과를 확인합니다.</li>
                  {remote && (
                    <li>
                      저장 성공을 확인한 기록은 서버에 보관됩니다.
                      로그아웃하거나 기기를 바꿔도 같은 계정으로 다시 볼 수
                      있습니다. 로그인 없이 체험한 기록은 자동으로 옮겨지지
                      않습니다.
                    </li>
                  )}
                  <li>
                    제출 및 성장 기록에서 전체 공개에 동의하고 제출합니다.
                  </li>
                  <li>
                    이후 내용을 수정했다면 재제출해야 교수자에게 반영됩니다.
                  </li>
                </ol>
                <h3>교수자</h3>
                <p>
                  {remote
                    ? "교수자 계정으로 로그인하면 소속 학과의 제출된 이력과 당시 평가 기준을 열람하고, 평가 항목·목표·확보한 합격자 평균을 설정할 수 있습니다."
                    : "상단 체험 역할에서 교수자 화면으로 전환하세요. 제출된 이력과 과거 평가 기준을 열람하고, 평가 항목·목표·확보한 합격자 평균을 설정할 수 있습니다."}
                </p>
                <h3>현재 저장 범위</h3>
                <p>
                  {remote
                    ? "저장 버튼으로 확인된 기록은 서버에 보관됩니다. 다른 기기에서 같은 계정으로 로그인하면 다시 불러올 수 있습니다. 제출본은 제출 당시 이력과 기준을 보관합니다."
                    : "데이터는 이 기기의 브라우저 저장소에만 보관됩니다. 서버 로그인·다른 기기 동기화·실제 사용자 간 권한 분리는 아직 연결되지 않았습니다. 브라우저 데이터를 지우면 체험 기록도 삭제됩니다."}
                </p>
                <h3>파일 출력</h3>
                <p>
                  내보내기에서 PDF 인쇄용 문서, 편집 가능한 Word, Excel을 만들
                  수 있습니다. 교수자 Excel은 제출본만 포함합니다.
                </p>
                {!remote && (
                  <button className="button" onClick={() => setResetOpen(true)}>
                    <RotateCcw size={16} />
                    가상 데이터 초기화
                  </button>
                )}
              </div>,
            )}
          <footer className="page-footer">
            <span>
              커리어노트{" "}
              <span className="muted">· 항공서비스학과 커리어 관리</span>
            </span>
            <span>오늘의 기록, 내일의 가능성 · v0.5.0</span>
          </footer>
        </main>
      </div>
      {entry && (
        <EntryForm
          entry={entry}
          entries={state.career.entries}
          onClose={() => setEntry(null)}
          onSave={async (e) => {
            await save({
              ...state,
              career: {
                ...state.career,
                entries: [
                  ...state.career.entries.filter((x) => x.id !== e.id),
                  e,
                ],
              },
            });
            notify("커리어 기록을 저장했습니다.");
          }}
          onDelete={
            state.career.entries.some((e) => e.id === entry.id)
              ? async (id) => {
                  await save({
                    ...state,
                    career: {
                      ...state.career,
                      entries: state.career.entries.filter((e) => e.id !== id),
                    },
                  });
                  notify("기록을 삭제했습니다. 이전 제출본은 유지됩니다.");
                }
              : undefined
          }
        />
      )}
      {role === "student" && (
        <BulkEntry
          open={bulkOpen}
          existing={state.career.entries}
          onClose={() => setBulkOpen(false)}
          onSave={async (rows) => {
            const next = appendBulk(state, rows);
            await save(next);
            notify(
              `${next.career.entries.length - state.career.entries.length}건의 커리어 기록을 저장했습니다.`,
            );
          }}
        />
      )}
      {detail && (
        <Modal title="커리어 상세 정보" onClose={() => setDetail(null)}>
          <div className="detail">
            <span className="pill">{categories[detail.category].label}</span>
            <h2>{detail.title}</h2>
            <p>{detail.organization}</p>
            <dl>
              <dt>기간 / 날짜</dt>
              <dd>
                {detail.start}
                {categories[detail.category].point
                  ? ""
                  : ` ~ ${detail.ongoing ? "현재" : detail.end}`}
              </dd>
              <dt>세부 구분</dt>
              <dd>{detail.subtype || "—"}</dd>
              <dt>수치</dt>
              <dd>
                {format(detail.value)}
                {detail.scale ? ` / ${detail.scale}` : ""}
              </dd>
              <dt>상세 내용</dt>
              <dd>{detail.description || "등록된 상세 내용이 없습니다."}</dd>
            </dl>
            {role === "student" && !view && (
              <button
                className="button primary"
                onClick={() => {
                  setEntry(detail);
                  setDetail(null);
                }}
              >
                이 기록 수정
              </button>
            )}
          </div>
        </Modal>
      )}
      {submitOpen && (
        <Modal title="현재 이력 제출" onClose={() => setSubmitOpen(false)}>
          <div className="submit-dialog">
            {submitError && (
              <p className="error" role="alert">
                {submitError}
              </p>
            )}
            <p>
              기본 인적사항을 포함한{" "}
              <strong>전체 {state.career.entries.length}개 이력</strong>을
              교수자에게 공개합니다. 선택 공개는 제공하지 않습니다.
            </p>
            <label>
              제출 학기
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
              >
                {[2024, 2025, 2026, 2027].flatMap((y) =>
                  [1, 2].map((s) => (
                    <option key={`${y}-${s}`} value={`${y}-${s}`}>
                      {y}학년도 {s}학기
                    </option>
                  )),
                )}
              </select>
            </label>
            <label className="check consent">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              전체 커리어 정보의 교수자 공개에 동의합니다.
            </label>
            <p className="small muted">
              재제출 시 새로운 제출본을 만들며, 기존 제출본은 보관합니다. 현재는
              가상 데이터 체험입니다.
            </p>
            <button
              className="button primary full"
              disabled={!consent || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  if (remote)
                    setState(
                      await remote.backend.submit(
                        state,
                        semester,
                        consent,
                        requestId,
                      ),
                    );
                  else await save(submit(state, semester, consent, requestId));
                  setSubmitOpen(false);
                  notify("새 제출본을 보관했습니다.");
                } catch (err) {
                  setSubmitError((err as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "제출 중" : "동의하고 제출"}
            </button>
          </div>
        </Modal>
      )}
      {exportOpen && (
        <Modal
          title="커리어 문서 내보내기"
          onClose={() => setExportOpen(false)}
        >
          <div className="export-options">
            {exportError && (
              <p className="error" role="alert">
                {exportError}
              </p>
            )}
            <p>
              {view
                ? "선택한 제출본과 당시 평가 기준"
                : "현재 작성 중인 개인 이력과 현재 평가 기준"}
              으로 생성합니다.
            </p>
            <button
              className="export-option"
              onClick={() => {
                setExportOpen(false);
                setTimeout(() => window.print(), 100);
              }}
            >
              <FileText />
              <span>
                <strong>PDF · 인쇄용 문서</strong>
                <small>인쇄 창에서 ‘PDF로 저장’ 선택 · 그래프 포함</small>
              </span>
              <ChevronRight />
            </button>
            <button
              className="export-option"
              disabled={exporting}
              onClick={() => doExport("word")}
            >
              <FileText />
              <span>
                <strong>Word 문서 (.docx)</strong>
                <small>편집 가능한 이력과 상세 활동 정보</small>
              </span>
              <ChevronRight />
            </button>
            <button
              className="export-option"
              disabled={exporting}
              onClick={() => doExport("excel")}
            >
              <FileText />
              <span>
                <strong>Excel 데이터 (.xlsx)</strong>
                <small>기본 정보 · 전체 활동 · 역량 수치</small>
              </span>
              <ChevronRight />
            </button>
          </div>
        </Modal>
      )}
      {resetOpen && (
        <Modal title="가상 데이터 초기화" onClose={() => setResetOpen(false)}>
          <div className="detail">
            <p>
              이 브라우저에서 작성한 가상 이력과 제출본을 모두 삭제하고 예시
              데이터로 되돌립니다.
            </p>
            <button className="button danger" onClick={resetDemo}>
              가상 데이터 삭제 및 초기화
            </button>
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
      <div className="print-document">
        <h1>{selectedCareer.profile.name} · 커리어 요약</h1>
        <p>
          가상 데이터 | {selectedCareer.profile.studentId} |{" "}
          {selectedCareer.profile.department} |{" "}
          {view ? view.semester + " 제출본" : "개인 작성본"}
        </p>
        <p>
          {selectedCareer.profile.email} {selectedCareer.profile.phone}
        </p>
        {summary}
        <h2>커리어 타임라인</h2>
        <Timeline career={selectedCareer} />
        <h2>취업 역량 비교</h2>
        <Radar
          career={selectedCareer}
          criteria={selectedCriteria}
          mode={mode}
        />
        <p>
          달성률은 합격 확률이 아닙니다. 평가 기준 버전:{" "}
          {selectedCriteria.version}
        </p>
        <h2>상세 활동 이력</h2>
        {selectedCareer.entries.map((e) => (
          <section key={e.id}>
            <h3>
              {categories[e.category].label} · {e.title}
            </h3>
            <p>
              {e.organization} | {e.start}{" "}
              {categories[e.category].point
                ? ""
                : `~ ${e.ongoing ? "현재" : e.end}`}{" "}
              | {e.subtype} {e.value === null ? "" : format(e.value)}
            </p>
            <p>{e.description}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
