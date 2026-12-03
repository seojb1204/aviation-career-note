import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  defaultMetrics,
  type AppState,
  type Career,
  type Criteria,
  type Submission,
} from "./domain";
export type Role = "student" | "teacher" | "admin";
export interface Member {
  user_id: string;
  email: string;
  role: Role;
  active: boolean;
  version: number;
}
export class MembershipRequiredError extends Error {
  constructor(public readonly inactive: boolean) {
    super(
      inactive
        ? "계정 사용이 중지되어 있습니다. 담당자에게 문의해 주세요."
        : "학과 소속과 학생·교수자 역할 등록을 기다리고 있습니다. 담당자에게 로그인한 이메일을 알려주세요.",
    );
    this.name = "MembershipRequiredError";
  }
}
export interface Workspace {
  role: Role;
  userId: string;
  departmentId: string;
  state: AppState;
}
export interface Backend {
  auditExport?: (owners: string[], format: 'excel' | 'word' | 'pdf') => Promise<void>;
  saveStudent?: (student: CurrentStudent, career: Career) => Promise<CurrentStudent>;
  loadEditing?: import("./editingDraft").DraftStore["loadEditing"];
  saveEditing?: import("./editingDraft").DraftStore["saveEditing"];
  listChanges?: (owner: string, before?: number) => Promise<Change[]>;
  listCurrentStudents: (after?: string) => Promise<CurrentStudent[]>;
  listMembers: (after?: string) => Promise<Member[]>;
  updateMember: (
    member: Member,
    role: "student" | "teacher",
    active: boolean,
  ) => Promise<void>;
  load: () => Promise<Workspace>;
  save: (current: AppState, next: AppState, role: Role) => Promise<AppState>;
  submit: (
    state: AppState,
    semester: string,
    consent: boolean,
    requestId: string,
  ) => Promise<AppState>;
  signOut: () => Promise<void>;
}
export interface Change {
  id: number;
  owner_id: string;
  revision: number;
  entry_id: string | null;
  kind: 'added' | 'edited' | 'deleted' | 'profile';
  changed_at: string;
}
export interface CurrentStudent {
  owner_id: string;
  career: Career;
  revision: number;
  updated_at: string;
}
export const emptyCareer = (): Career => ({
  profile: {
    name: "",
    studentId: "",
    department: "",
    grade: "",
    email: "",
    phone: "",
  },
  entries: [],
  confirmed: [],
});
export const emptyCriteria = (): Criteria => ({
  version: "",
  scope: { grade: null, airline: null },
  metrics: defaultMetrics.map((m) => ({ ...m, target: null, accepted: null })),
});
export function readableError(error: unknown): Error {
  const raw = error as { message?: string; code?: string };
  if (/membership_conflict/.test(raw.message || ""))
    return Error(
      "다른 화면에서 계정이 변경됐습니다. 목록을 새로고침하고 다시 확인해 주세요.",
    );
  if (
    raw.code === "40001" ||
    /revision_conflict|criteria_conflict/.test(raw.message || "")
  )
    return Error(
      "다른 화면에서 이력 또는 평가 기준이 변경됐습니다. 현재 입력을 복사해 둔 뒤 서버 새로고침 후 다시 시도해 주세요.",
    );
  if (raw.code === "42501" || /not_authorized/.test(raw.message || ""))
    return Error(
      "이 작업에 대한 권한이 없습니다. 계정과 학과 소속을 확인해 주세요.",
    );
  if (/request_id_conflict/.test(raw.message || ""))
    return Error(
      "같은 제출 요청의 내용이 달라졌습니다. 제출 창을 다시 열어 새 요청으로 제출해 주세요.",
    );
  if (/invalid_career|invalid_ongoing/.test(raw.message || ""))
    return Error(
      "입력값을 확인해 주세요. 날짜·음수·중복 기록·학점 및 어학 점수 범위가 올바르지 않습니다.",
    );
  if (/criteria_required/.test(raw.message || ""))
    return Error("교수자가 평가 기준을 먼저 저장해야 제출할 수 있습니다.");
  if (/invalid_metrics/.test(raw.message || ""))
    return Error("평가 항목의 이름·출처·집계·단위·목표를 확인해 주세요.");
  if (/profile_required|draft_required/.test(raw.message || ""))
    return Error("이름과 학번을 입력하고 이력을 저장한 뒤 제출해 주세요.");
  if (/invalid_consent/.test(raw.message || ""))
    return Error("제출 학기와 전체 이력 공개 동의를 확인해 주세요.");
  return Error(
    "서버 요청을 완료하지 못했습니다. 연결을 확인하고 다시 시도해 주세요. 저장 성공이 확인되기 전에는 입력 창을 닫지 마세요.",
  );
}
export function createBackend(client: SupabaseClient): Backend {
  const load = async (): Promise<Workspace> => {
    const { data: identity, error: authError } = await client.auth.getUser();
    if (authError || !identity.user)
      throw Error("로그인이 만료되었습니다. 다시 로그인해 주세요.");
    const readMembership = () =>
      client
        .from("career_memberships")
        .select("user_id,department_id,role,active")
        .eq("user_id", identity.user.id)
        .maybeSingle();
    let { data: membership, error: memberError } = await readMembership();
    if (memberError) throw readableError(memberError);
    if (!membership) {
      const { error } = await client.rpc("career_enroll_google_student");
      if (error) {
        if (/verified_google_account_required/.test(error.message || ""))
          throw new MembershipRequiredError(false);
        if (/enrollment_not_configured/.test(error.message || ""))
          throw Error("학생 가입 준비 중입니다. 잠시 후 다시 시도해 주세요.");
        throw readableError(error);
      }
      const enrolled = await readMembership();
      if (enrolled.error) throw readableError(enrolled.error);
      membership = enrolled.data;
    }
    if (!membership?.active)
      throw new MembershipRequiredError(
        Boolean(membership && !membership.active),
      );
    const role = membership.role as Role;
    if (role !== "student" && role !== "teacher" && role !== "admin")
      throw Error("등록되지 않은 역할입니다.");
    const [draft, criteria] = await Promise.all([
      role === "student"
        ? client
            .from("career_drafts")
            .select("career,revision,updated_at")
            .eq("owner_id", identity.user.id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      client
        .from("career_criteria_versions")
        .select("criteria")
        .eq("department_id", membership.department_id)
        .order("version_no", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (draft.error || criteria.error)
      throw readableError(draft.error || criteria.error);
    const submissions: Submission[] = [];
    // Retrieve every accessible snapshot instead of silently truncating at the API row limit.
    let cursor: { time: string; id: string } | null = null;
    for (;;) {
      let query = client
        .from("career_submissions")
        .select(
          "id,owner_id,request_id,semester,career,criteria,consent_at,submitted_at",
        )
        .order("submitted_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(500);
      if (cursor)
        query = query.or(
          `submitted_at.lt.${cursor.time},and(submitted_at.eq.${cursor.time},id.lt.${cursor.id})`,
        );
      const { data, error } = await query;
      if (error) throw readableError(error);
      for (const s of data || [])
        submissions.push({
          id: s.id,
          ownerId: s.owner_id,
          studentId: s.career.profile.studentId,
          requestId: s.request_id,
          semester: s.semester,
          career: s.career,
          criteria: s.criteria,
          consentAt: s.consent_at,
          submittedAt: s.submitted_at,
        });
      if (!data || data.length < 500) break;
      const last = data[data.length - 1];
      cursor = { time: last.submitted_at, id: last.id };
    }
    return {
      role,
      userId: identity.user.id,
      departmentId: membership.department_id,
      state: {
        schema: 1,
        career: draft.data?.career || emptyCareer(),
        revision: draft.data?.revision || 0,
        savedAt: draft.data?.updated_at,
        criteria: criteria.data?.criteria || emptyCriteria(),
        submissions,
      },
    };
  };
  return {
    listChanges: async (owner, before) => {
      let query = client.from('career_changes').select('id,owner_id,revision,entry_id,kind,changed_at').eq('owner_id', owner).order('id', {ascending: false}).limit(50);
      if (before) query = query.lt('id', before);
      const {data, error} = await query;
      if (error) throw readableError(error);
      return data || [];
    },
    listCurrentStudents: async (after) => {
      const { data, error } = await client.rpc("career_list_current_students", {
        p_after: after || null,
      });
      if (error) throw readableError(error);
      return data || [];
    },
    listMembers: async (after) => {
      const { data, error } = await client.rpc("career_list_members", {
        p_after: after || null,
      });
      if (error) throw readableError(error);
      return data || [];
    },
    updateMember: async (member, role, active) => {
      const { error } = await client.rpc("career_update_member", {
        p_user_id: member.user_id,
        p_role: role,
        p_active: active,
        p_expected_version: member.version,
      });
      if (error) throw readableError(error);
    },
    load,
    save: async (current, next, role) => {
      if (role === "teacher" || role === "admin") {
        const { error } = await client.rpc("career_publish_criteria", {
          p_metrics: next.criteria.metrics,
          p_expected_id: current.criteria.version || null,
        });
        if (error) throw readableError(error);
        return (await load()).state;
      }
      const { data, error } = await client.rpc("career_save_draft", {
        p_career: next.career,
        p_expected_revision: current.revision,
      });
      if (error) throw readableError(error);
      return {
        ...current,
        career: structuredClone(next.career),
        revision: data.revision,
        savedAt: data.updated_at || new Date().toISOString(),
      };
    },
    submit: async (state, semester, consent, requestId) => {
      const { error } = await client.rpc("career_submit_snapshot", {
        p_semester: semester,
        p_consent: consent,
        p_request_id: requestId,
        p_expected_revision: state.revision,
        p_expected_criteria: state.criteria.version || null,
      });
      if (error) throw readableError(error);
      return (await load()).state;
    },
    signOut: async () => {
      const { error } = await client.auth.signOut();
      if (error) throw readableError(error);
    },
  };
}
const env = import.meta.env || {};
export const serverConfigured =
  !!env.VITE_SUPABASE_URL && !!env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configIncomplete =
  !!env.VITE_SUPABASE_URL !== !!env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = serverConfigured && env.VITE_API_MODE !== 'http'
  ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    })
  : null;
