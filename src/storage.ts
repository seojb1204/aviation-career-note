import type { AppState } from "./domain";
import { seed } from "./seed";
const KEY = "career-note-demo-v1";
export function loadState(): { state: AppState; error: string } {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { state: seed(), error: "" };
    const data = JSON.parse(raw);
    if (
      data.schema !== 1 ||
      !Array.isArray(data.career?.entries) ||
      !Array.isArray(data.criteria?.metrics) ||
      !Array.isArray(data.submissions)
    )
      throw Error();
    return { state: data, error: "" };
  } catch {
    return {
      state: seed(),
      error:
        "저장된 데이터를 읽을 수 없습니다. 기존 저장 내용은 덮어쓰지 않았습니다. 새로고침하거나 데모를 초기화해 주세요.",
    };
  }
}
export async function persist(next: AppState, expectedRevision: number) {
  const write = () => {
    const raw = localStorage.getItem(KEY);
    if (raw && JSON.parse(raw).revision !== expectedRevision)
      throw Error(
        "다른 탭에서 변경되었습니다. 새로고침 후 다시 시도해 주세요.",
      );
    localStorage.setItem(
      KEY,
      JSON.stringify({ ...next, revision: expectedRevision + 1 }),
    );
    return { ...next, revision: expectedRevision + 1 };
  };
  if (navigator.locks) return navigator.locks.request(KEY, async () => write());
  return write();
}
export function resetDemo() {
  localStorage.removeItem(KEY);
  location.reload();
}
