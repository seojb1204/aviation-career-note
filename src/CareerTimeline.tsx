import { entryValue } from "./domain";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Maximize2, X, Minus, Plus } from "lucide-react";
import { categories, format, today, type Career, type Entry } from "./domain";
import {
  careerFlow,
  dateTime,
  endDate,
  fitView,
  flowColors,
  FLOW_MARGIN,
  zoomView,
  boundView,
  type FlowView,
} from "./careerFlow";

export function Timeline({
  career,
  onSelect,
  print = false,
}: {
  career: Career;
  onSelect?: (e: Entry) => void;
  print?: boolean;
}) {
  const [filter, setFilter] = useState("all"),
    [period, setPeriod] = useState("all");
  const [expanded, setExpanded] = useState(false),
    [width, setWidth] = useState(print ? 1000 : 800),
    [view, setView] = useState<FlowView>(fitView);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const chart = useRef<HTMLDivElement>(null),
    suppressClick = useRef(0);
  const clip = useId().replace(/:/g, "");
  const asOf = career.asOf || today();
  const entries = useMemo(
    () =>
      career.entries.filter(
        (e) =>
          (filter === "all" || e.category === filter) &&
          (period === "all" ||
            endDate(e, asOf) >=
              `${Number(asOf.slice(0, 4)) - Number(period) + 1}-01-01`),
      ),
    [career.entries, filter, period, asOf],
  );
  const layout = useMemo(
    () => careerFlow(entries, asOf, width, !print),
    [entries, asOf, width, print],
  );
  const selected = layout.items.find((i) => i.entry.id === selectedId)?.entry;
  const latest = useRef({ view, layout });
  latest.current = { view, layout };
  const changeView = (v: FlowView) => {
    latest.current.view = v;
    setView(v);
  };
  useEffect(() => {
    setView(fitView);
  }, [entries]);
  useEffect(() => {
    if (print) return;
    const el = chart.current;
    if (!el) return;
    const resize = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      if (w > 0) {
        setWidth(w);
        setView(fitView);
      }
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded, layout.items.length > 0, print]);
  useEffect(() => {
    if (!expanded) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", close);
    return () => {
      document.body.style.overflow = old;
      window.removeEventListener("keydown", close);
    };
  }, [expanded]);
  useEffect(() => {
    const el = chart.current;
    if (!el) return;
    type Gesture = {
      mode: "pending" | "pan" | "vertical" | "pinch";
      x: number;
      y: number;
      distance: number;
      mid: number;
      view: FlowView;
    };
    let gesture: Gesture | null = null;
    const local = (x: number) =>
      x - el.getBoundingClientRect().left - FLOW_MARGIN;
    const pinch = (ts: TouchList) => ({
      distance: Math.max(
        1,
        Math.hypot(
          ts[1].clientX - ts[0].clientX,
          ts[1].clientY - ts[0].clientY,
        ),
      ),
      mid: local((ts[0].clientX + ts[1].clientX) / 2),
    });
    const start = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        const p = pinch(e.touches);
        gesture = {
          mode: "pinch",
          x: 0,
          y: 0,
          ...p,
          view: { ...latest.current.view },
        };
        suppressClick.current = Date.now() + 700;
        if (e.cancelable) e.preventDefault();
      } else if (e.touches.length === 1)
        gesture = {
          mode: "pending",
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          distance: 0,
          mid: 0,
          view: { ...latest.current.view },
        };
    };
    const move = (e: TouchEvent) => {
      if (!gesture) return;
      const { layout: l } = latest.current;
      if (e.touches.length >= 2) {
        if (gesture.mode !== "pinch") {
          start(e);
          return;
        }
        const p = pinch(e.touches);
        if (e.cancelable) e.preventDefault();
        suppressClick.current = Date.now() + 700;
        changeView(
          zoomView(
            gesture.view,
            (gesture.view.scale * p.distance) / gesture.distance,
            gesture.mid,
            p.mid,
            l.plotWidth,
            l.maxScale,
          ),
        );
        return;
      }
      if (e.touches.length !== 1 || gesture.mode === "pinch") return;
      const dx = e.touches[0].clientX - gesture.x,
        dy = e.touches[0].clientY - gesture.y;
      if (gesture.mode === "pending" && Math.hypot(dx, dy) > 8) {
        gesture.mode =
          Math.abs(dx) > Math.abs(dy) * 1.2 && gesture.view.scale > 1
            ? "pan"
            : "vertical";
        suppressClick.current = Date.now() + 700;
      }
      if (gesture.mode === "pan") {
        if (e.cancelable) e.preventDefault();
        suppressClick.current = Date.now() + 700;
        changeView(
          boundView(
            gesture.view.scale,
            gesture.view.offset - dx / (l.plotWidth * gesture.view.scale),
            l.maxScale,
          ),
        );
      }
    };
    const end = (e: TouchEvent) => {
      if (gesture && gesture.mode !== "pending")
        suppressClick.current = Date.now() + 400;
      if (e.touches.length === 1) {
        gesture = {
          mode: "pending",
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          distance: 0,
          mid: 0,
          view: { ...latest.current.view },
        };
      } else gesture = null;
    };
    const cancel = () => {
      gesture = null;
      suppressClick.current = Date.now() + 400;
    };
    el.addEventListener("touchstart", start, { passive: false });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", cancel);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", cancel);
    };
  }, [layout.items.length > 0, expanded]);
  const x = (n: number) =>
    FLOW_MARGIN + (n - view.offset) * layout.plotWidth * view.scale;
  const select = (e: Entry) => {
    if (Date.now() >= suppressClick.current) setSelectedId(e.id);
  };
  const zoom = (factor: number) =>
    changeView(
      zoomView(
        view,
        view.scale * factor,
        layout.plotWidth / 2,
        layout.plotWidth / 2,
        layout.plotWidth,
        layout.maxScale,
      ),
    );
  const ticks: {x: number; label: string; key: string}[] = [];
  const leftTime = layout.timeAt(view.offset),
    rightTime = layout.timeAt(view.offset + 1 / view.scale);
  const firstYear = new Date(leftTime).getUTCFullYear(),
    lastYear = new Date(rightTime).getUTCFullYear();
  const stride = Math.max(
    1,
    Math.ceil(
      (lastYear - firstYear + 1) /
        Math.max(2, Math.floor(layout.plotWidth / 64)),
    ),
  );
  for (let y = firstYear; y <= lastYear; y++) {
    const t = dateTime(`${y}-01-01`),
      px = x(layout.normalizeTime(t));
    if (px >= FLOW_MARGIN && px <= width - FLOW_MARGIN)
      ticks.push({
        x: px,
        label: ticks.length % stride === 0 && !ticks.some(tick => tick.label && Math.abs(tick.x - px) < 55) ? String(y) : "",
        key: String(y),
      });
  }
  if (rightTime - leftTime < 370 * 86400000) {
    const d = new Date(leftTime);
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + 1);
    let last = -100;
    while (d.getTime() < rightTime) {
      const px = x(layout.normalizeTime(d.getTime()));
      if (
        d.getUTCMonth() !== 0 &&
        px - last > 64 &&
        !ticks.some((t) => Math.abs(t.x - px) < 60)
      ) {
        ticks.push({
          x: px,
          label: `${d.getUTCMonth() + 1}월`,
          key: d.toISOString(),
        });
        last = px;
      }
      d.setUTCMonth(d.getUTCMonth() + 1);
    }
  }
  const rangeLabel = `${new Date(leftTime).toISOString().slice(0, 10)} — ${new Date(rightTime).toISOString().slice(0, 10)}`;
  return (
    <div className={`career-flow duration-flow${expanded ? " expanded" : ""}`}>
      <div className="flow-tools">
        <select
          aria-label="흐름 기간"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          <option value="all">전체 기간</option>
          <option value="1">최근 1년 활동</option>
          <option value="3">최근 3년 활동</option>
        </select>
        <select
          aria-label="흐름 분류"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">모든 분야</option>
          {Object.entries(categories).map(([key, c]) => (
            <option key={key} value={key}>
              {c.label}
            </option>
          ))}
        </select>
        <button className="button" onClick={() => changeView(fitView)}>
          전체 보기
        </button>
        <button
          className="button"
          aria-label="시간축 축소"
          disabled={view.scale <= 1}
          onClick={() => zoom(1 / 1.5)}
        >
          <Minus size={17} />
        </button>
        <button
          className="button"
          aria-label="시간축 확대"
          disabled={view.scale >= layout.maxScale}
          onClick={() => zoom(1.5)}
        >
          <Plus size={17} />
        </button>
        <button
          className="button"
          aria-label={expanded ? "확대 닫기" : "그래프 확대"}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X size={17} /> : <Maximize2 size={17} />}
        </button>
      </div>
      <div className="duration-legend" aria-label="그래프 범례">
        {[
          ["education", "학력"],
          ["career", "경력"],
          ["activity", "활동"],
          ["point", "단일 시점"],
        ].map(([key, label]) => (
          <span key={key}>
            <i
              className={key === "point" ? "point" : ""}
              style={{ background: flowColors[key as keyof typeof flowColors] }}
            />
            {label}
          </span>
        ))}
      </div>
      {layout.compressionBoundary !== null && <small className="duration-compression">고등학교 구간 축소 표시</small>}
      {!layout.items.length ? (
        <p className="empty">표시할 기록이 없습니다.</p>
      ) : (
        <>
          <div
            className="duration-viewport"
            ref={chart}
            role="region"
            aria-label="커리어 흐름 그래프"
            tabIndex={0}
            data-scale={view.scale}
            data-offset={view.offset}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                changeView(
                  boundView(
                    view.scale,
                    view.offset +
                      ((e.key === "ArrowRight" ? 1 : -1) * 0.15) / view.scale,
                    layout.maxScale,
                  ),
                );
              } else if (e.key === "Home") {
                e.preventDefault();
                changeView(fitView);
              } else if (e.key === "+" || e.key === "=") {
                e.preventDefault();
                zoom(1.5);
              } else if (e.key === "-") {
                e.preventDefault();
                zoom(1 / 1.5);
              }
            }}
          >
            <svg
              className="duration-chart"
              width={width}
              height={layout.height}
              viewBox={print ? `0 0 ${width} ${layout.height}` : undefined}
              aria-label="실제 기간에 따른 학력·경력·활동"
            >
              <defs>
                <clipPath id={clip}>
                  <rect
                    x={FLOW_MARGIN}
                    y={0}
                    width={layout.plotWidth}
                    height={layout.baseline}
                  />
                </clipPath>
              </defs>
              {ticks.map((t) => (
                <g key={t.key}>
                  <line
                    x1={t.x}
                    x2={t.x}
                    y1={12}
                    y2={layout.baseline}
                    stroke="#e6ebf2"
                  />
                  <text
                    x={t.x}
                    y={layout.baseline + 25}
                    textAnchor="middle"
                    fontSize={13}
                    fill="#54677e"
                  >
                    {t.label}
                  </text>
                </g>
              ))}
              {layout.compressionBoundary !== null && x(layout.compressionBoundary) >= FLOW_MARGIN && x(layout.compressionBoundary) <= width - FLOW_MARGIN && (
                <text x={x(layout.compressionBoundary)} y={layout.baseline + 13} textAnchor="middle" fill="#8a611d" fontSize={15}>//</text>
              )}
              <line
                x1={FLOW_MARGIN}
                x2={width - FLOW_MARGIN}
                y1={layout.baseline}
                y2={layout.baseline}
                stroke="#8a9ab0"
              />
              <g clipPath={`url(#${clip})`}>
                {layout.items.map((i) => {
                  const a = x(i.from),
                    b = x(i.to),
                    y = layout.baseline - (i.row + 1) * 56 + 6;
                  if (b < FLOW_MARGIN || a > width - FLOW_MARGIN) return null;
                  const left = Math.max(FLOW_MARGIN, a),
                    right = Math.min(width - FLOW_MARGIN, b),
                    available = right - left;
                  const hitLeft = Math.max(
                    FLOW_MARGIN,
                    Math.min(width - FLOW_MARGIN - 44, (a + b) / 2 - 22),
                  );
                  const hitStart = Math.min(left, hitLeft),
                    hitEnd = Math.max(right, hitLeft + 44);
                  const chars = Math.floor((available - 18) / 13),
                    label =
                      chars >= 3
                        ? i.entry.title.length > chars
                          ? i.entry.title.slice(0, chars - 1) + "…"
                          : i.entry.title
                        : "";
                  const isPoint = i.group === "point",
                    selected = selectedId === i.entry.id;
                  const next = layout.items
                    .filter(
                      (other) => other.row === i.row && other.from > i.from,
                    )
                    .reduce(
                      (n, other) => Math.min(n, x(other.from) - 22),
                      width - FLOW_MARGIN,
                    );
                  const pointChars = Math.floor((next - a - 16) / 13);
                  const pointLabel =
                    pointChars >= 3
                      ? i.entry.title.length > pointChars
                        ? i.entry.title.slice(0, pointChars - 1) + "…"
                        : i.entry.title
                      : "";
                  return (
                    <g
                      key={i.entry.id}
                      className="duration-event"
                      role="button"
                      tabIndex={0}
                      aria-pressed={selected}
                      aria-label={`${categories[i.entry.category].label}: ${i.entry.title}, ${i.entry.start}${!isPoint ? ` ~ ${endDate(i.entry, asOf)}` : ""}`}
                      data-id={i.entry.id}
                      data-row={i.row}
                      data-group={i.group}
                      onClick={() => select(i.entry)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(i.entry.id);
                        }
                      }}
                    >
                      <title>{i.entry.title}</title>
                      {selected && (
                        <rect
                          className="selection-outline"
                          x={hitStart}
                          y={y - 4}
                          width={hitEnd - hitStart}
                          height={44}
                          rx={4}
                          fill="#edf4ff"
                          stroke="#1e4f9e"
                          strokeWidth={2}
                        />
                      )}
                      {isPoint ? (
                        <circle
                          className="record-dot"
                          cx={a}
                          cy={y + 17}
                          r={6}
                          fill={flowColors.point}
                        />
                      ) : (
                        <rect
                          className="record-bar"
                          x={a}
                          y={y}
                          width={b - a}
                          height={34}
                          fill={flowColors[i.group]}
                        />
                      )}
                      {!isPoint && a === b && (
                        <line
                          className="record-instant"
                          x1={a}
                          x2={a}
                          y1={y}
                          y2={y + 34}
                          stroke={flowColors[i.group]}
                          strokeWidth={1}
                        />
                      )}
                      {!isPoint && label && (
                        <text
                          x={left + 8}
                          y={y + (available > 240 ? 14 : 22)}
                          fill="white"
                          fontSize={13}
                          fontWeight={600}
                          pointerEvents="none"
                        >
                          {label}
                        </text>
                      )}
                      {!isPoint && available > 240 && (
                        <text
                          x={left + 8}
                          y={y + 29}
                          fill="white"
                          fontSize={12}
                          pointerEvents="none"
                        >
                          {i.entry.start} —{" "}
                          {i.entry.ongoing ? "현재" : endDate(i.entry, asOf)}
                        </text>
                      )}
                      {isPoint && pointLabel && (
                        <text
                          x={a + 12}
                          y={y + 22}
                          fill="#745222"
                          fontSize={13}
                        >
                          {pointLabel}
                        </text>
                      )}
                      <rect
                        className="record-hit"
                        x={hitStart}
                        y={y - 5}
                        width={hitEnd - hitStart}
                        height={44}
                        fill="transparent"
                      />
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
          <div className="duration-range">{rangeLabel}</div>
          <div className="duration-detail" aria-live="polite">
            {selected ? (
              <>
                <div>
                  <span className="duration-kind">
                    {categories[selected.category].label}
                  </span>
                  <h3>{selected.title}</h3>
                  <p>{selected.organization}</p>
                  <dl>
                    <div>
                      <dt>시작일</dt>
                      <dd>{selected.start}</dd>
                    </div>
                    {!categories[selected.category].point && (
                      <div>
                        <dt>종료일</dt>
                        <dd>
                          {selected.ongoing
                            ? `진행 중 · ${asOf} 기준`
                            : selected.end || selected.start}
                        </dd>
                      </div>
                    )}
                    {entryValue(selected) !== null && (
                      <div>
                        <dt>수치</dt>
                        <dd>
                          {format(entryValue(selected))}
                          {selected.scale ? ` / ${selected.scale}` : ""}
                        </dd>
                      </div>
                    )}
                  </dl>
                  {selected.description && (
                    <p className="duration-description">
                      {selected.description}
                    </p>
                  )}
                </div>
                {onSelect && (
                  <button className="button" onClick={() => onSelect(selected)}>
                    상세 보기
                  </button>
                )}
              </>
            ) : (
              <p>막대나 점을 선택하세요.</p>
            )}
          </div>
        </>
      )}
      {layout.invalidCount > 0 && (
        <p role="status" className="error">
          날짜 확인이 필요한 기록 {layout.invalidCount}건은 그래프에서
          제외했습니다.
        </p>
      )}
    </div>
  );
}
