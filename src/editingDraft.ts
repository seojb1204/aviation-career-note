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
let signedOut = false;
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key === 'career-note:logout') { signedOut = true; clearEditingCaches(false); }
});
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
  if (signedOut && value) throw Error('로그아웃되었습니다. 다시 로그인해 주세요.');
  if (value)
    window.localStorage.setItem(draftStorageKey(owner), JSON.stringify(value));
  else window.localStorage.removeItem(draftStorageKey(owner));
}

/** Only editing caches; saved records and demo data are untouched. */
export function clearEditingCaches(broadcast = true) {
  signedOut = true;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    for (const key of Object.keys(storage))
      if (key.startsWith('career-note:editing:')) storage.removeItem(key);
  }
  if (broadcast) window.localStorage.setItem('career-note:logout', String(Date.now()));
}
