export interface EditingDraft {
  base: unknown;
  profile: unknown;
  rows: unknown[];
  confirmed: string[];
  paste: string;
  savedAt: string;
}
export interface DraftStore {
  loadEditing: (
    slot?: string,
  ) => Promise<{ payload: EditingDraft | null; version: number }>;
  saveEditing: (
    payload: EditingDraft | null,
    version: number,
    slot?: string,
  ) => Promise<{ version: number }>;
}
export const draftStorageKey = (owner: string) =>
  "career-note:editing:" + owner;
export function readEditing(owner: string): EditingDraft | null {
  try {
    return JSON.parse(
      window.localStorage.getItem(draftStorageKey(owner)) || "null",
    );
  } catch {
    return null;
  }
}
export function writeEditing(owner: string, value: EditingDraft | null) {
  if (value)
    window.localStorage.setItem(draftStorageKey(owner), JSON.stringify(value));
  else window.localStorage.removeItem(draftStorageKey(owner));
}
