import { useState } from "react";
import { flushSync } from "react-dom";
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
import CareerEditor from "./CareerEditor";
import CareerCards from "./CareerCards";
import AdminMembers from "./AdminMembers";
import CurrentStudents from "./CurrentStudents";
import ChangeHistory from "./ChangeHistory";
import UsageGuide from "./UsageGuide";
import { personalCsv } from "./reporting";
import "./style.css";
import SiteSettings from "./SiteSettings";
const studentNav = [
  ["dashboard", "나의 대시보드", LayoutDashboard],
  ["career", "기록 입력·수정", NotebookPen],
  ["submissions", "과거 제출 자료", History],
] as const;
const teacherNav = [
  ["teacher", "학생 현황", Users],
  ["criteria", "평가 기준 관리", Settings],
  ["archives", "과거 제출 자료", History],
] as const;
const titles: Record<string, string> = {
  dashboard: "나의 대시보드",
  career: "기록 입력·수정",
  timeline: "성장 그래프",
  submissions: "과거 제출 자료",
  archives: "과거 제출 자료",
  teacher: "학생 현황",
  criteria: "평가 기준 관리",
  guide: "이용 안내",
  accounts: "계정 관리",
  settings: "사이트 설정",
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
    start: "",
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
  const [cardGroup, setCardGroup] = useState<{
    title: string;
    entries: Entry[];
  } | null>(null);
  const [detail, setDetail] = useState<Entry | null>(null);
  const [error, setError] = useState(loaded.error);
  const [toast, setToast] = useState("");
  const [mode, setMode] = useState<"target" | "accepted">("target");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportError, setExportError] = useState("");
  const [view, setView] = useState<Submission | null>(null);
  const [compare, setCompare] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const changePage = (p: string) => {
    if (p === "career") {
      setBulkOpen(true);
      setMenu(false);
      return;
    }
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
    "",
    <>
      <Radar career={selectedCareer} criteria={selectedCriteria} mode={mode} />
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
    "커리어 흐름",
    "",
    <Timeline career={selectedCareer} onSelect={setDetail} />,
  );
  const details = (career = selectedCareer) => (
    <div className="record-list">
      {career.entries.length === 0 ? (
        <div className="empty">
          아직 기록이 없습니다. 첫 경험을 추가해 보세요.
        </div>
      ) : (
        career.entries.map((e) => (
          <button
            key={e.id}
            className="record"
            onClick={() => {
              setCardGroup(null);
              setDetail(e);
            }}
          >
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
      {panel("제출된 전체 이력", "", details())}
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
              aria-haspopup={id === "career" ? "dialog" : undefined}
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
          <button
            className="guide-button"
            onClick={() => changePage("settings")}
          >
            사이트 설정 · QR
          </button>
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
                  : "학생 최신 기록 확인"}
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
            {!remote && <span className="demo-tag">둘러보기</span>}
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
        <main>
          <div className="page-heading">
            <h1>{titles[page]}</h1>
          </div>
          {role === "student" && page === "dashboard" && !menu && (
            <div className="dashboard-actions" aria-label="기록 작업">
              <button
                className="button primary"
                onClick={() => setEntry(initialEntry())}
              >
                <Plus size={18} />새 기록 쓰기
              </button>
              <button className="button" onClick={() => setBulkOpen(true)}>
                <NotebookPen size={18} />
                전체 입력·수정
              </button>
              <button className="button" onClick={() => setExportOpen(true)}>
                <Download size={18} />
                내보내기
              </button>
            </div>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {page === "settings" && <SiteSettings />}
          {page === "accounts" && role === "admin" && remote && (
            <AdminMembers backend={remote.backend} />
          )}
          {page === "dashboard" && (
            <>
              <div className="profile-strip">
                <strong>{state.career.profile.name || "내 기록"}</strong>
                <span>
                  {state.career.profile.department}
                  {state.career.profile.grade &&
                    ` · ${state.career.profile.grade}학년`}
                </span>
              </div>
              {timeline}
              <details className="panel career-summary">
                <summary>분야별 기록</summary>
                <CareerCards
                  career={state.career}
                  onSelect={setDetail}
                  onMore={(title, entries) => setCardGroup({ title, entries })}
                />
              </details>
              {comparison}
              <section className="panel remaining-goals">
                <h2>목표까지 남은 것</h2>
                {state.criteria.metrics
                  .filter(
                    (m) =>
                      m.target !== null &&
                      actual(state.career, m) !== null &&
                      actual(state.career, m)! < m.target!,
                  )
                  .slice(0, 3)
                  .map((m) => (
                    <p key={m.id}>
                      {m.name}{" "}
                      <strong>
                        +{format(m.target! - actual(state.career, m)!)}
                        {m.unit}
                      </strong>
                    </p>
                  ))}
                {!state.criteria.metrics.some(
                  (m) =>
                    m.target !== null &&
                    actual(state.career, m) !== null &&
                    actual(state.career, m)! < m.target!,
                ) && <p>입력된 기록에서 부족한 목표가 없습니다.</p>}
              </section>
              {remote && (
                <details className="change-history-access">
                  <summary>변경 이력</summary>
                  <ChangeHistory
                    key={state.revision}
                    backend={remote.backend}
                    owner={remote.workspace.userId}
                  />
                </details>
              )}
            </>
          )}
          {page === "submissions" &&
            (view ? (
              versionView
            ) : (
              <>
                {panel(
                  "이전에 제출한 기록",
                  "",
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
                      <h3>보관된 과거 제출 자료가 없습니다.</h3>
                      <p>
                        이전 제출본이 있을 때만 표시됩니다. 이제는 저장한 기록을
                        교수자가 바로 확인합니다.
                      </p>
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
                    </>,
                  )}
              </>
            ))}
          {page === "teacher" && (role === "teacher" || role === "admin") && (
            <CurrentStudents
              backend={remote?.backend}
              viewerKey={remote?.workspace.userId || 'demo'}
              onDemoSave={remote ? undefined : async career=>save({...state,career})}
              criteria={state.criteria}
              demo={[
                {
                  owner_id: "demo-student",
                  career: state.career,
                  revision: state.revision,
                  updated_at: "",
                },
              ]}
            />
          )}
          {page === "archives" &&
            (view ? (
              versionView
            ) : (
              <>
                {panel(
                  "이전 제출 학생 현황",
                  "",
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
                        <h3>보관된 과거 제출 자료가 없습니다.</h3>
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
              "",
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
              "새 기록과 기존 수정을 구분하고 저장하세요. 별도 제출은 필요하지 않습니다.",
              <div className="prose">
                <UsageGuide />
                <h3>학생</h3>
                <ol>
                  {remote && (
                    <li>
                      Google로 로그인하면 학생 계정이 만들어집니다. 다음에도
                      같은 Google 계정으로 로그인하세요.
                    </li>
                  )}
                  <li>
                    기록 입력·수정 → 기본 정보에서 이름·학번·학과·학년 등을
                    입력하고 저장합니다.
                  </li>
                  <li>
                    새 기록 쓰기에서 자격증·어학·봉사·학력 등 종류를 고른 뒤
                    활동명·기관·날짜·점수 등을 입력하고 저장합니다.
                  </li>
                  <li>
                    커리어 흐름과 대시보드의 취업 준비 현황에서 입력 결과를
                    확인합니다.
                  </li>
                  {remote && (
                    <li>
                      저장 성공을 확인한 기록은 서버에 보관됩니다.
                      로그아웃하거나 기기를 바꿔도 같은 계정으로 다시 볼 수
                      있습니다. 로그인 없이 체험한 기록은 자동으로 옮겨지지
                      않습니다.
                    </li>
                  )}
                  <li>
                    새로운 시험 결과는 새 기록으로 추가하세요. 시험·활동 날짜를
                    기준으로 성장 과정이 남습니다.
                  </li>
                  <li>
                    잘못 입력한 값은 기존 기록 수정에서 고치세요. 저장 성공한
                    내용부터 같은 학과 교수자에게 보입니다.
                  </li>
                </ol>
                <h3>교수자</h3>
                <p>
                  {remote
                    ? "교수자 계정으로 로그인하면 소속 학과의 최신 저장 기록을 열람하고, 평가 항목·목표·확보한 합격자 평균을 설정할 수 있습니다."
                    : "상단 체험 역할에서 교수자 화면으로 전환하세요. 이 브라우저에 저장한 학생 기록을 열람하고, 평가 항목·목표·확보한 합격자 평균을 설정할 수 있습니다."}
                </p>
                <h3>현재 저장 범위</h3>
                <p>
                  {remote
                    ? "저장 버튼으로 확인된 기록은 서버에 보관됩니다. 다른 기기에서 같은 계정으로 로그인하면 다시 불러올 수 있습니다. 제출본은 제출 당시 이력과 기준을 보관합니다."
                    : "로그인 없이 작성한 기록은 이 브라우저에만 보관됩니다. 같은 계정으로 다른 기기에서 이어서 사용하려면 로그인하세요. 브라우저 데이터를 지우면 둘러보기 기록도 삭제됩니다."}
                </p>
                <h3>파일 출력</h3>
                <p>
                  내보내기에서 PDF 인쇄용 문서, 편집 가능한 Word, Excel을 만들
                  수 있습니다. 학생 현황에서는 최신 기록을, 과거 제출 자료에서는
                  과거 제출본을 내보냅니다.
                </p>
                {!remote && (
                  <button className="button" onClick={() => setResetOpen(true)}>
                    <RotateCcw size={16} />
                    둘러보기 기록 초기화
                  </button>
                )}
              </div>,
            )}
          <footer className="page-footer">
            <span>
              커리어노트{" "}
              <span className="muted">· 항공서비스학과 커리어 관리</span>
            </span>
            <span>v0.6.0</span>
          </footer>
        </main>
      </div>
      {entry && (
        <EntryForm
          onLatest={async () => {
            const latest = remote
              ? (await remote.backend.load()).state
              : loadState().state;
            setState(latest);
            return latest.career;
          }}
          draftKey={remote?.workspace.userId || "demo"}
          draftBackend={remote?.backend}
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
      {role === "student" && bulkOpen && (
        <CareerEditor
          career={state.career}
          shared={!!remote}
          onLatest={async () => {
            const latest = remote
              ? (await remote.backend.load()).state
              : loadState().state;
            setState(latest);
            return latest.career;
          }}
          draftKey={remote?.workspace.userId || "demo"}
          draftBackend={remote?.backend}
          onClose={() => setBulkOpen(false)}
          onSave={async (career) => {
            await save({ ...state, career });
            notify(
              `기본 정보와 커리어 기록 ${career.entries.length}건을 전체 저장했습니다.`,
            );
          }}
        />
      )}
      {cardGroup && (
        <Modal title={cardGroup.title} onClose={() => setCardGroup(null)}>
          <div className="detail">
            {details({ ...state.career, entries: cardGroup.entries })}
          </div>
        </Modal>
      )}
      {detail && (
        <Modal title="커리어 상세 정보" onClose={() => setDetail(null)}>
          <div className="detail">
            <span className="pill">{categories[detail.category].label}</span>
            <h2>{detail.title}</h2>
            {detail.organization !== detail.title && (
              <p>{detail.organization}</p>
            )}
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
              {!(
                detail.category === "education" && detail.subtype === "고등학교"
              ) && (
                <>
                  <dt>수치</dt>
                  <dd>
                    {format(detail.value)}
                    {detail.scale ? ` / ${detail.scale}` : ""}
                  </dd>
                </>
              )}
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
            <button
              className="export-option"
              onClick={() => {
                flushSync(() => setExportOpen(false));
                window.print();
              }}
            >
              <FileText />
              <span>
                <strong>PDF · 인쇄용 문서</strong>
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
              </span>
              <ChevronRight />
            </button>
            <details>
              <summary>데이터 백업</summary>{" "}
              <button
                className="export-option"
                onClick={() =>
                  download(
                    new Blob([personalCsv(selectedCareer)], {
                      type: "text/csv;charset=utf-8",
                    }),
                    "커리어노트_개인기록.csv",
                  )
                }
              >
                표 파일 (CSV)
              </button>
              {role === "student" && (
                <button
                  className="export-option"
                  onClick={() =>
                    download(
                      new Blob(
                        [
                          JSON.stringify(
                            { exportedAt: new Date().toISOString(), ...state },
                            null,
                            2,
                          ),
                        ],
                        { type: "application/json" },
                      ),
                      "커리어노트_전체기록.json",
                    )
                  }
                >
                  전체 기록 백업 (JSON)
                </button>
              )}
              <button
                className="export-option"
                disabled={exporting}
                onClick={() => doExport("excel")}
              >
                <FileText />
                <span>
                  <strong>Excel 데이터 (.xlsx)</strong>
                </span>
                <ChevronRight />
              </button>
            </details>{" "}
          </div>
        </Modal>
      )}
      {resetOpen && (
        <Modal title="둘러보기 기록 초기화" onClose={() => setResetOpen(false)}>
          <div className="detail">
            <p>
              이 브라우저의 둘러보기에서 작성한 이력과 제출본을 모두 삭제하고
              예시 데이터로 되돌립니다.
            </p>
            <button className="button danger" onClick={resetDemo}>
              둘러보기 기록 삭제 및 초기화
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
          {selectedCareer.profile.studentId} |{" "}
          {selectedCareer.profile.department} |{" "}
          {view ? view.semester + " 제출본" : "개인 작성본"}
        </p>
        <p>
          {selectedCareer.profile.email} {selectedCareer.profile.phone}
        </p>
        {summary}
        <h2>커리어 타임라인</h2>
        <Timeline career={selectedCareer} print />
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
