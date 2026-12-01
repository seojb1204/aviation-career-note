import type { Career, Entry } from "./domain";
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export function mergeDraft(
  base: Career,
  mine: Career,
  latest: Career,
  choices: Record<string, "mine" | "latest"> = {},
) {
  const conflicts: {
    key: string;
    name: string;
    mine: string;
    latest: string;
  }[] = [];
  const choose = (
    key: string,
    name: string,
    b: unknown,
    m: unknown,
    l: unknown,
  ) => {
    if (same(m, b)) return l;
    if (same(l, b) || same(m, l)) return m;
    const describe = (v: any) =>
      v === undefined
        ? "삭제됨"
        : typeof v === "object"
          ? `${v.title} · ${v.start} · ${v.value ?? ""} ${v.description || ""}`
          : String(v);
    if (!choices[key])
      conflicts.push({ key, name, mine: describe(m), latest: describe(l) });
    return choices[key] === "mine" ? m : l;
  };
  const profile = { ...latest.profile };
  for (const key of Object.keys(profile) as (keyof Career["profile"])[])
    profile[key] = choose(
      "profile:" + key,
      ({name:'이름',studentId:'학번',department:'학과',grade:'학년',email:'이메일',phone:'연락처'})[key],
      base.profile[key],
      mine.profile[key],
      latest.profile[key],
    ) as string;
  const entries: Entry[] = [];
  for (const id of new Set(
    [...latest.entries, ...mine.entries, ...base.entries].map((e) => e.id),
  )) {
    const b = base.entries.find((e) => e.id === id),
      m = mine.entries.find((e) => e.id === id),
      l = latest.entries.find((e) => e.id === id);
    const e = choose("entry:" + id, m?.title || l?.title || "기록", b, m, l) as
      | Entry
      | undefined;
    if (e) entries.push(e);
  }
  return {
    conflicts,
    career: {
      ...latest,
      profile,
      entries,
      confirmed: same(mine.confirmed, base.confirmed)
        ? latest.confirmed
        : mine.confirmed,
    } as Career,
  };
}
