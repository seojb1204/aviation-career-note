import { useEffect, useRef, useState } from "react";
import type { Entry } from "./domain";
import type { Backend } from "./backend";
import { readEditing, writeEditing, type EditingDraft } from "./editingDraft";
export function useEntryDraft(
  owner: string,
  backend: Pick<Backend, "loadEditing" | "saveEditing"> | undefined,
  entry: Entry,
  entries: Entry[],
  setEntry: (e: Entry) => void,
) {
  const key = owner + ":single",
    [ready, setReady] = useState(false),
    [choices, setChoices] = useState<EditingDraft[]>([]),
    [status, setStatus] = useState("");
  const original = useRef<Entry | null>(
      entries.find((e) => e.id === entry.id) || null,
    ),
    initial = useRef(JSON.stringify(entry)),
    version = useRef(0),
    blocked = useRef(false),
    consumed = useRef(false),
    queue = useRef(Promise.resolve());
  useEffect(() => {
    let alive = true;
    (async () => {
      const local = readEditing(key),
        all = local ? [local] : [];
      try {
        if (backend?.loadEditing) {
          const r = await backend.loadEditing("single");
          version.current = r.version;
          if (r.payload && JSON.stringify(r.payload) !== JSON.stringify(local))
            all.push(r.payload);
        }
      } catch {
        blocked.current = true;
        setStatus("서버 임시본 연결 실패 · 이 기기에 보관");
      }
      if (alive) {
        setChoices(all);
        setReady(!all.length);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!ready || consumed.current || JSON.stringify(entry) === initial.current)
      return;
    const payload: EditingDraft = {
      base: original.current,
      profile: {},
      rows: [entry],
      confirmed: [],
      paste: "",
      savedAt: new Date().toISOString(),
    };
    try {
      writeEditing(key, payload);
      setStatus("이 기기에 임시 저장됨");
    } catch {
      setStatus("기기 임시 저장 실패");
    }
    const timer = setTimeout(() => {
      if (!backend?.saveEditing || blocked.current) return;
      queue.current = queue.current.then(async () => {
        if (consumed.current) return;
        try {
          const r = await backend.saveEditing!(
            payload,
            version.current,
            "single",
          );
          version.current = r.version;
          setStatus("임시 저장됨");
        } catch (e) {
          setStatus((e as Error).message);
          if ((e as Error).message.includes("다른 기기"))
            blocked.current = true;
        }
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [entry, ready]);
  useEffect(()=>{const reconnect=async()=>{if(!ready)return;if(blocked.current&&backend?.loadEditing){try{const remote=await backend.loadEditing('single');version.current=remote.version;blocked.current=false;if(remote.payload){const local=readEditing(key);setChoices(local?[local,remote.payload]:[remote.payload]);setReady(false);return;}}catch{return;}}setEntry({...entry});};window.addEventListener('online',reconnect);return()=>window.removeEventListener('online',reconnect);},[entry,ready]);
  const clear = async () => {
    try {
      if (backend?.saveEditing && !blocked.current) {
        const r = await backend.saveEditing(null, version.current, "single");
        version.current = r.version;
      }
      writeEditing(key, null);
    } catch {
      setStatus("임시본 정리를 완료하지 못했습니다.");
    }
  };
  const beforeSave = async () => {
    if (!ready) throw Error("작성 중인 기록을 먼저 선택해 주세요.");
    const latest = entries.find((e) => e.id === entry.id) || null;
    if (JSON.stringify(latest) !== JSON.stringify(original.current))
      throw Error(
        "다른 화면에서 기록이 변경되었습니다. 내 입력은 임시본으로 보관됩니다. 최신 기록을 확인해 주세요.",
      );
    consumed.current = true;
    await queue.current;
  };
  return {
    rebase: (latest: Entry | null) => {
      original.current = latest;
    },
    ready,
    beforeSave,
    failed: () => {
      consumed.current = false;
    },
    clear,
    notice: (
      <>
        <p className="editor-draft-status" role="status">
          {status}
        </p>
        {!!choices.length && (
          <section className="editor-recovery">
            <strong>작성 중인 기록이 있습니다</strong>
            {choices.map((d, i) => (
              <button
                type="button"
                className="button"
                key={i}
                onClick={() => {
                  original.current = d.base as Entry | null;
                  setEntry(d.rows[0] as Entry);
                  initial.current = "";
                  setChoices([]);
                  setReady(true);
                }}
              >
                이어쓰기 · {new Date(d.savedAt).toLocaleString("ko-KR")}
              </button>
            ))}
            <button
              type="button"
              className="button"
              onClick={async () => {
                await clear();
                setChoices([]);
                setReady(true);
              }}
            >
              임시본 삭제
            </button>
          </section>
        )}
      </>
    ),
  };
}
