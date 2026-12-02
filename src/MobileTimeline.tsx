import { useEffect, useMemo, useRef, useState } from "react";
import { categories, entryValue, format, today, type Career } from "./domain";
import {
  mobileTimeline,
  mobileGroups,
  mobileLanes,
  mobileBounds,
  mobileZoom,
  monthTime,
  type MobileView,
} from "./mobileTimelineModel";

const monthLabel = (month: number) => {
  const date = new Date(monthTime(month));
  return `${date.getUTCFullYear()}.${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
};
export default function MobileTimeline({ career }: { career: Career }) {
  const asOf = career.asOf || today();
  const model = useMemo(
    () => mobileTimeline(career.entries, asOf),
    [career.entries, asOf],
  );
  const [view, setView] = useState(model.initial),
    [selectedId, setSelectedId] = useState(""),
    [width, setWidth] = useState(240);
  const plot = useRef<HTMLDivElement>(null),
    mini = useRef<HTMLDivElement>(null),
    suppress = useRef(0);
  const current = useRef({ view, model, width });
  current.current = { view, model, width };
  const change = (next: MobileView) => {
    const bounded = mobileBounds(
      next,
      current.current.model.min,
      current.current.model.max,
    );
    current.current.view = bounded;
    setView(bounded);
  };
  useEffect(() => {
    setView(model.initial);
    setSelectedId("");
  }, [model]);
  useEffect(() => {
    const el = plot.current;
    if (!el) return;
    const resize = () =>
      setWidth(Math.max(1, el.getBoundingClientRect().width - 60));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = plot.current;
    if (!el) return;
    type Gesture = {
      mode: "pending" | "pan" | "vertical" | "pinch";
      x: number;
      y: number;
      distance: number;
      anchor: number;
      view: MobileView;
    };
    let gesture: Gesture | null = null;
    const local = (clientX: number) =>
      (clientX - el.getBoundingClientRect().left - 60) / current.current.width;
    const start = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        const a = e.touches[0],
          b = e.touches[1];
        gesture = {
          mode: "pinch",
          x: 0,
          y: 0,
          distance: Math.max(
            1,
            Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
          ),
          anchor: local((a.clientX + b.clientX) / 2),
          view: { ...current.current.view },
        };
        suppress.current = Date.now() + 500;
        if (e.cancelable) e.preventDefault();
      } else if (e.touches.length === 1)
        gesture = {
          mode: "pending",
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          distance: 1,
          anchor: 0,
          view: { ...current.current.view },
        };
    };
    const move = (e: TouchEvent) => {
      if (!gesture) return;
      const { model, width } = current.current;
      if (e.touches.length >= 2) {
        if (gesture.mode !== "pinch") {
          start(e);
          return;
        }
        const a = e.touches[0],
          b = e.touches[1];
        if (e.cancelable) e.preventDefault();
        suppress.current = Date.now() + 500;
        change(
          mobileZoom(
            gesture.view,
            Math.max(
              1,
              Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
            ) / gesture.distance,
            gesture.anchor,
            local((a.clientX + b.clientX) / 2),
            model.min,
            model.max,
          ),
        );
        return;
      }
      if (e.touches.length !== 1 || gesture.mode === "pinch") return;
      const dx = e.touches[0].clientX - gesture.x,
        dy = e.touches[0].clientY - gesture.y;
      if (gesture.mode === "pending" && Math.hypot(dx, dy) > 7) {
        gesture.mode = Math.abs(dx) > Math.abs(dy) * 1.2 ? "pan" : "vertical";
        suppress.current = Date.now() + 500;
      }
      if (gesture.mode === "pan") {
        if (e.cancelable) e.preventDefault();
        suppress.current = Date.now() + 500;
        change({
          ...gesture.view,
          position: gesture.view.position - (dx / width) * gesture.view.span,
        });
      }
    };
    const end = (e: TouchEvent) => {
      if (gesture && gesture.mode !== "pending")
        suppress.current = Date.now() + 350;
      gesture = null;
      if (e.touches.length === 1) start(e);
    };
    el.addEventListener("touchstart", start, { passive: false });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, []);
  const visible = model.records
    .filter((r) => r.from < view.position + view.span && r.to > view.position)
    .sort((a, b) => a.from - b.from);
  const selected = visible.find((r) => r.entry.id === selectedId) || visible[0];
  const select = (id: string) => {
    if (Date.now() >= suppress.current) setSelectedId(id);
  };
  const px = (month: number) => ((month - view.position) / view.span) * width;
  const overviewAt = (clientX: number) => {
    const rect = mini.current!.getBoundingClientRect();
    change({
      ...current.current.view,
      position:
        current.current.model.min +
        ((clientX - rect.left) / rect.width) *
          (current.current.model.max - current.current.model.min) -
        current.current.view.span / 2,
    });
  };
  const miniDragging = useRef<number | null>(null);
  const mouse = useRef<{ id: number; x: number; view: MobileView } | null>(
    null,
  );
  const years = [];
  for (
    let y = Math.floor(model.min / 12);
    y <= Math.floor((model.max - 0.001) / 12);
    y++
  )
    years.push(y);
  const ticks: number[] = [];
  for (let m = Math.floor(view.position); m < view.position + view.span; m++)
    ticks.push(m);
  const range = `${monthLabel(view.position)} – ${monthLabel(view.position + view.span - 0.00001)}`;
  return (
    <div
      className="mobile-timeline"
      data-position={view.position}
      data-span={view.span}
    >
      <p className="mt-range">{range}</p>
      <div className="mt-mini-years">
        {years
          .filter(
            (_, i) =>
              i === 0 ||
              i === years.length - 1 ||
              i % Math.max(1, Math.ceil(years.length / 4)) === 0,
          )
          .map((year) => (
            <span key={year}>{year}</span>
          ))}
      </div>
      <div
        className="mt-minimap"
        ref={mini}
        role="slider"
        tabIndex={0}
        aria-label="전체 경력 미니맵"
        aria-valuemin={model.min}
        aria-valuemax={model.max - view.span}
        aria-valuenow={view.position}
        aria-valuetext={range}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          miniDragging.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          overviewAt(e.clientX);
        }}
        onPointerMove={(e) => {
          if (miniDragging.current === e.pointerId) overviewAt(e.clientX);
        }}
        onPointerUp={() => (miniDragging.current = null)}
        onPointerCancel={() => (miniDragging.current = null)}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            change({
              ...view,
              position:
                e.key === "Home"
                  ? model.min
                  : e.key === "End"
                    ? model.max - view.span
                    : view.position + (e.key === "ArrowLeft" ? -1 : 1),
            });
          }
        }}
      >
        {model.records.map((r) => (
          <i
            key={r.entry.id}
            className={r.point ? "point" : ""}
            style={{
              left: `${((r.from - model.min) / (model.max - model.min)) * 100}%`,
              width: `${((r.to - r.from) / (model.max - model.min)) * 100}%`,
              top: 3 + mobileGroups.findIndex((g) => g.id === r.group) * 5,
              background: mobileGroups.find((g) => g.id === r.group)!.color,
            }}
          />
        ))}
        <span
          className="mt-selector"
          style={{
            left: `${((view.position - model.min) / (model.max - model.min)) * 100}%`,
            width: `${(view.span / (model.max - model.min)) * 100}%`,
          }}
        />
      </div>
      <div className="mt-legend">
        {mobileGroups.map((g) => (
          <span key={g.id}>
            <i style={{ background: g.color }} />
            {g.label}
          </span>
        ))}
      </div>
      <div
        className="mt-plot"
        ref={plot}
        role="region"
        aria-label="모바일 경력 기간 그래프"
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button === 0)
            mouse.current = {
              id: e.pointerId,
              x: e.clientX,
              view: { ...view },
            };
        }}
        onPointerMove={(e) => {
          const m = mouse.current;
          if (!m || m.id !== e.pointerId || !(e.buttons & 1)) return;
          const dx = e.clientX - m.x;
          if (Math.abs(dx) < 7) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          suppress.current = Date.now() + 400;
          change({
            ...m.view,
            position: m.view.position - (dx / width) * m.view.span,
          });
        }}
        onPointerUp={() => (mouse.current = null)}
        onPointerCancel={() => (mouse.current = null)}
        onKeyDown={(e) => {
          if (
            e.target === e.currentTarget &&
            ["ArrowLeft", "ArrowRight"].includes(e.key)
          ) {
            e.preventDefault();
            change({
              ...view,
              position: view.position + (e.key === "ArrowLeft" ? -1 : 1),
            });
          }
        }}
      >
        <div className="mt-axis">
          <span />
          <div className="mt-axis-clip">
            <div className="mt-years">
              {[...new Set(ticks.map((m) => Math.floor(m / 12)))].map((y) => (
                <span key={y} style={{ left: Math.max(0, px(y * 12)) }}>
                  {y}년
                </span>
              ))}
            </div>
            <div className="mt-months">
              {ticks.map((m) => (
                <span key={m} style={{ left: px(m), width: width / view.span }}>
                  {String((m % 12) + 1).padStart(2, "0")}
                </span>
              ))}
            </div>
          </div>
        </div>
        {mobileGroups.map((group) => {
          const lanes = mobileLanes(
            visible.filter((r) => r.group === group.id),
            view,
            width,
          );
          const count = Math.max(1, ...lanes.map((r) => r.lane + 1));
          return (
            <div
              className="mt-row"
              key={group.id}
              style={{ height: Math.max(49, count * 44 + 5) }}
            >
              <span className="mt-label">{group.label}</span>
              <div className="mt-track">
                {ticks.map((m) => (
                  <i className="mt-gridline" key={m} style={{ left: px(m) }} />
                ))}
                {lanes.map((r) => {
                  const a = Math.max(0, px(r.from)),
                    b = Math.min(width, px(r.to)),
                    barWidth = r.point ? 12 : Math.max(0, b - a),
                    hitLeft = Math.max(
                      0,
                      Math.min(width - 44, (a + b) / 2 - 22),
                    );
                  return (
                    <div
                      key={r.entry.id}
                      className="mt-event"
                      style={{ top: r.lane * 44 + 5 }}
                    >
                      <span
                        className={`mt-bar${r.point ? " point" : ""}${selected?.entry.id === r.entry.id ? " selected" : ""}`}
                        style={{
                          left: a,
                          width: barWidth,
                          background: group.color,
                        }}
                      >
                        {!r.point && barWidth > 65 ? r.entry.title : ""}
                      </span>
                      <button
                        className="mt-hit"
                        aria-label={`${categories[r.entry.category].label}: ${r.entry.title}`}
                        aria-pressed={selected?.entry.id === r.entry.id}
                        style={{
                          left: Math.min(a, hitLeft),
                          width:
                            Math.max(b, hitLeft + 44) - Math.min(a, hitLeft),
                        }}
                        onClick={() => select(r.entry.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-detail" aria-live="polite">
        {selected ? (
          <>
            <span className="mt-pill">
              {categories[selected.entry.category].label}
            </span>
            <h3>{selected.entry.title}</h3>
            <p>
              {selected.entry.start}
              {!selected.point &&
                ` – ${selected.entry.ongoing ? "현재" : selected.entry.end || selected.entry.start}`}
            </p>
            <p>{selected.entry.organization}</p>
            {entryValue(selected.entry) !== null && (
              <p>
                {format(entryValue(selected.entry))}
                {selected.entry.scale ? ` / ${selected.entry.scale}` : ""}
              </p>
            )}
            {selected.entry.description && <p>{selected.entry.description}</p>}
          </>
        ) : (
          <p>이 기간에 등록된 기록이 없습니다.</p>
        )}
      </div>
      <h3 className="mt-records-title">이 기간의 기록</h3>
      <div className="mt-records">
        {visible.map((r) => (
          <button
            key={r.entry.id}
            className={selected?.entry.id === r.entry.id ? "selected" : ""}
            onClick={() => select(r.entry.id)}
          >
            <b>{r.entry.title}</b>
            <small>
              {r.entry.start}
              {!r.point &&
                ` – ${r.entry.ongoing ? "현재" : r.entry.end || r.entry.start}`}{" "}
              · {categories[r.entry.category].label}
            </small>
          </button>
        ))}
        {!visible.length && <p>이 기간에 등록된 기록이 없습니다.</p>}
      </div>
      {!!model.previous.length && (
        <details className="mt-previous">
          <summary>이전 학력</summary>
          {model.previous.map((e) => (
            <p key={e.id}>
              <b>{e.title}</b>
              <br />
              {e.start} – {e.ongoing ? "현재" : e.end || e.start}
            </p>
          ))}
        </details>
      )}
      {!!model.invalidCount && (
        <p role="status">날짜 확인이 필요한 기록 {model.invalidCount}건</p>
      )}
    </div>
  );
}
