import {
  emptyCareer,
  emptyCriteria,
  readableError,
  type Backend,
  type Workspace,
} from "./backend";
import { clearEditingCaches } from './editingDraft';
export class LoginRequired extends Error {}
async function api(path: string, body?: unknown) {
  const response = await fetch("/api/" + path, {
    credentials: "same-origin",
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (response.status === 401) throw new LoginRequired("다시 로그인해 주세요.");
  const data = await response.json().catch(() => {
    throw Error(
      "서버 연결에 실패했습니다. 입력은 유지됩니다. 잠시 후 다시 시도해 주세요.",
    );
  });
  if (data.detail === "editing_conflict")
    throw Error(
      "다른 기기에서 임시본이 변경되었습니다. 내 입력은 이 기기에 보관됩니다.",
    );
  if (!response.ok) {
    if (data.detail === "inactive_account")
      throw Error("계정 사용이 중지되어 있습니다. 담당자에게 문의해 주세요.");
    throw readableError(data);
  }
  return data;
}
export function createHttpBackend(): Backend {
  const load = async (): Promise<Workspace> => {
    const data = await api("workspace");
    let after = data.snapshotAfter;
    const seen = new Set<string>();
    while (after) {
      if (seen.has(after)) throw Error('과거 자료 조회가 중단되었습니다. 다시 시도해 주세요.');
      seen.add(after);
      const page = await api('snapshots?after='+encodeURIComponent(after));
      data.snapshots.push(...page.snapshots);
      after = page.snapshotAfter;
    }
    data.snapshots.sort((a: any,b: any)=>b.submitted_at.localeCompare(a.submitted_at)||b.id.localeCompare(a.id));
    return {
      role: data.role,
      userId: data.userId,
      departmentId: data.departmentId,
      state: {
        schema: 1,
        career: data.draft?.career || emptyCareer(),
        revision: data.draft?.revision || 0,
        savedAt: data.draft?.updated_at,
        criteria: data.criteria || emptyCriteria(),
        submissions: data.snapshots.map((s: any) => ({
          id: s.id,
          ownerId: s.owner_id,
          studentId: s.career.profile.studentId,
          requestId: s.request_id,
          semester: s.semester,
          career: s.career,
          criteria: s.criteria,
          consentAt: s.consent_at,
          submittedAt: s.submitted_at,
        })),
      },
    };
  };
  return {
    auditExport: async (owners, format) => { await api('export-request', {owners, format}); },
    load,
    saveStudent: async (student, career) => {
      const result = await api('students/' + encodeURIComponent(student.owner_id), {career, revision:student.revision});
      return {...student, career:structuredClone(career), ...result};
    },
    loadEditing: (slot = "bulk") => api("editing?slot="+slot),
    saveEditing: (payload, version, slot="bulk") => api("editing", { payload, version, slot }),
    listCurrentStudents: (after) =>
      api("students" + (after ? "?after=" + encodeURIComponent(after) : "")),
    listMembers: (after) =>
      api("members" + (after ? "?after=" + encodeURIComponent(after) : "")),
    listChanges: (owner, before) =>
      api(
        "changes/" +
          encodeURIComponent(owner) +
          (before ? "?before=" + before : ""),
      ),
    updateMember: async (member, role, active) => {
      await api("member", {
        userId: member.user_id,
        version: member.version,
        role,
        active,
      });
    },
    save: async (current, next, role) => {
      if (role === "student") {
        const result = await api("save", {
          career: next.career,
          revision: current.revision,
        });
        return {
          ...current,
          career: structuredClone(next.career),
          revision: result.revision,
          savedAt: result.updated_at,
        };
      }
      await api("criteria", {
        metrics: next.criteria.metrics,
        expectedId: current.criteria.version || null,
      });
      return (await load()).state;
    },
    submit: async (state, semester, consent, requestId) => {
      await api("submit", {
        semester,
        consent,
        requestId,
        revision: state.revision,
        criteriaId: state.criteria.version || null,
      });
      return (await load()).state;
    },
    signOut: async () => {
      await api("logout", {});
      clearEditingCaches();
      location.assign("/");
    },
  };
}
