import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { FormattedMessage, useIntl } from "react-intl";

import type { DefenseFactoryResponse } from "../contract";

type DailyActivity = NonNullable<
  DefenseFactoryResponse<"dashboard_activity">["findings"]["daily"]
>;

export function OverviewActivityPlot({
  daily,
  fixedDaily,
  emptyMessage,
  hasRevealed,
  onRevealed,
}: {
  daily: DailyActivity;
  fixedDaily?: DefenseFactoryResponse<"dashboard_fixed_activity">["daily"];
  emptyMessage: ReactNode;
  hasRevealed: boolean;
  onRevealed: (revealed: boolean) => void;
}) {
  const intl = useIntl();
  const instructionsId = useId();
  const plotRef = useRef<HTMLDivElement>(null);
  const [selectedDate, setSelectedDate] = useState(daily[0]?.date);
  const [inspecting, setInspecting] = useState(false);
  const [reveal] = useState(() => !hasRevealed && daily.length > 1);
  const [revealComplete, setRevealComplete] = useState(false);
  const [revealInterrupted, setRevealInterrupted] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finishReveal = () => {
      if (preference.matches) setRevealComplete(true);
    };
    finishReveal();
    preference.addEventListener("change", finishReveal);
    return () => preference.removeEventListener("change", finishReveal);
  }, []);
  useEffect(() => {
    const plot = plotRef.current;
    if (!inspecting || !plot) return;
    const dismiss = (event: globalThis.PointerEvent) => {
      if (!event.composedPath().includes(plot)) setInspecting(false);
    };
    plot.ownerDocument.addEventListener("pointerdown", dismiss);
    return () => plot.ownerDocument.removeEventListener("pointerdown", dismiss);
  }, [inspecting]);
  const fixedCounts = new Map(
    fixedDaily?.map((day) => [
      day.date,
      day.by_severity.reduce((total, bucket) => total + bucket.count, 0),
    ]),
  );
  const points = daily.map((day) => ({
    date: day.date,
    fixed: fixedCounts.get(day.date),
    count: day.by_severity.reduce(
      (total, item) =>
        total +
        (item.key === "critical" || item.key === "high" ? item.count : 0),
      0,
    ),
  }));
  const hasDiscoveries = points.some(({ count }) => count > 0);
  const hasFixes = points.some(({ fixed }) => (fixed ?? 0) > 0);
  const hasActivity = hasDiscoveries || hasFixes;
  const isEmpty =
    !hasActivity &&
    (fixedDaily === undefined || points.every(({ fixed }) => fixed === 0));
  useEffect(() => {
    if (hasActivity) onRevealed(true);
  }, [hasActivity, onRevealed]);
  const step = Math.max(
    1,
    Math.ceil(Math.max(...points.flatMap((p) => [p.count, p.fixed ?? 0])) / 4),
  );
  const maximum = step * 4;
  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? 50 : (index / (points.length - 1)) * 100,
    y: 100 - (point.count / maximum) * 100,
  }));
  const fixedCoordinates = points.map((point, index) =>
    !hasFixes || point.fixed === undefined
      ? undefined
      : {
          x: coordinates[index].x,
          y: 100 - (point.fixed / maximum) * 100,
        },
  );
  // Match by UTC date, not response order. Missing dates break the line rather
  // than implying zero fixes; the API normally returns every day, including zeros.
  const fixedSegments: { x: number; y: number }[][] = [];
  fixedCoordinates.forEach((point, index) => {
    if (!point) return;
    if (index === 0 || !fixedCoordinates[index - 1]) fixedSegments.push([]);
    fixedSegments[fixedSegments.length - 1].push(point);
  });
  const fullDateLabel = (date: string) =>
    intl.formatDate(`${date}T00:00:00Z`, {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const line = coordinates.map(({ x, y }) => `${x},${y}`).join(" ");
  const index = Math.max(
    0,
    points.findIndex((point) => point.date === selectedDate),
  );
  const selected = points[index];
  const selectedCoordinate = coordinates[index];
  const selectedFixedCoordinate = fixedCoordinates[index];
  const selectedValue =
    fixedDaily === undefined
      ? intl.formatMessage(
          {
            id: "codexSecurity.overview.activityChart.inspect.value",
            defaultMessage: "Found {count} on {date} (UTC)",
            description:
              "Accessible value of the selected point in the daily new findings chart.",
          },
          {
            count: intl.formatNumber(selected.count),
            date: fullDateLabel(selected.date),
          },
        )
      : intl.formatMessage(
          {
            id: "codexSecurity.overview.activityChart.inspect.withFixes",
            defaultMessage:
              "Found {count}; marked fixed {fixed} on {date} (UTC)",
            description:
              "Accessible daily counts of new Critical and High findings and recorded fixes across all severities.",
          },
          {
            count: intl.formatNumber(selected.count),
            fixed:
              selected.fixed === undefined
                ? "—"
                : intl.formatNumber(selected.fixed),
            date: fullDateLabel(selected.date),
          },
        );

  function inspectPointer(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width) return;
    const fraction = Math.max(
      0,
      Math.min(1, (event.clientX - bounds.left) / bounds.width),
    );
    setSelectedDate(points[Math.round(fraction * (points.length - 1))].date);
    setInspecting(true);
    setRevealInterrupted(true);
  }

  function inspectKey(event: KeyboardEvent<HTMLDivElement>) {
    let next = index;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowDown":
        next = Math.max(0, index - 1);
        break;
      case "ArrowRight":
      case "ArrowUp":
        next = Math.min(points.length - 1, index + 1);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = points.length - 1;
        break;
      case "Escape":
        setInspecting(false);
        return;
      default:
        return;
    }
    event.preventDefault();
    setSelectedDate(points[next].date);
    setInspecting(true);
    setRevealInterrupted(true);
  }

  return (
    <div className="df-overview-activity-plot-frame text-[12px] leading-4 text-token-text-tertiary">
      {isEmpty && emptyMessage ? (
        <div className="pointer-events-none col-start-1 row-start-1">
          {emptyMessage}
        </div>
      ) : null}
      <div
        ref={plotRef}
        className="df-activity-chart-plot relative col-start-1 row-start-1"
        role="slider"
        tabIndex={0}
        aria-label={intl.formatMessage({
          id:
            fixedDaily === undefined
              ? "codexSecurity.overview.dailyTrend.inspect.label"
              : "codexSecurity.overview.dailyTrend.inspect.withFixes.label",
          defaultMessage:
            fixedDaily === undefined
              ? "Daily new Critical and High findings"
              : "Daily new Critical and High findings and recorded fixes",
          description:
            "Accessible label for the daily new findings chart on the Codex Security overview. Users can select a discovery date to inspect its count.",
        })}
        aria-describedby={instructionsId}
        aria-valuemin={0}
        aria-valuemax={points.length - 1}
        aria-valuenow={index}
        aria-valuetext={selectedValue}
        onFocus={() => {
          setInspecting(true);
          setRevealInterrupted(true);
        }}
        onBlur={() => setInspecting(false)}
        onKeyDown={inspectKey}
        onPointerDown={(event) => {
          event.currentTarget.focus();
          inspectPointer(event);
        }}
        onPointerMove={(event) => {
          if (event.pointerType === "mouse" || event.buttons > 0) {
            inspectPointer(event);
          }
        }}
        onPointerLeave={(event) => {
          if (
            event.pointerType === "mouse" &&
            event.currentTarget.ownerDocument.activeElement !==
              event.currentTarget
          ) {
            setInspecting(false);
          }
        }}
        onPointerCancel={() => setInspecting(false)}
      >
        <div
          className="df-activity-chart-marks absolute inset-0"
          data-reveal={
            hasActivity &&
            reveal &&
            !revealComplete &&
            !revealInterrupted
          }
          onAnimationEnd={() => setRevealComplete(true)}
          aria-hidden
        >
          {fixedSegments
            .filter((segment) => segment.length > 1)
            .map((segment, index) => (
              <div
                key={index}
                className="df-activity-chart-fixed-area absolute inset-0"
                style={{
                  clipPath: `polygon(${segment[0].x}% 100%, ${segment.map(({ x, y }) => `${x}% ${y}%`).join(", ")}, ${segment[segment.length - 1].x}% 100%)`,
                }}
              />
            ))}
          <svg
            className="df-activity-chart-line absolute inset-0 size-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            {fixedSegments.map((segment, index) => (
              <polyline
                key={index}
                data-series="fixed"
                points={segment.map(({ x, y }) => `${x},${y}`).join(" ")}
                fill="none"
                stroke="var(--df-fixed-color)"
                strokeWidth="2"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {hasDiscoveries ? (
              <polyline
                data-series="new"
                points={line}
                fill="none"
                stroke="var(--df-discovery-color)"
                strokeWidth="2"
                strokeDasharray="3 4"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
          </svg>
          {hasDiscoveries && points.length === 1 ? (
            <div
              className="df-activity-chart-point absolute"
              style={{ left: "50%", top: `${coordinates[0].y}%` }}
            />
          ) : null}
          {fixedSegments
            .filter((segment) => segment.length === 1)
            .map((segment, index) => (
              <div
                key={index}
                className="df-activity-chart-point df-activity-chart-point--fixed absolute"
                style={{ left: `${segment[0].x}%`, top: `${segment[0].y}%` }}
              />
            ))}
        </div>
        {inspecting ? (
          <div aria-hidden className="pointer-events-none absolute inset-0">
            {hasDiscoveries ? (
              <div
                className="df-activity-chart-point absolute"
                style={{
                  left: `${selectedCoordinate.x}%`,
                  top: `${selectedCoordinate.y}%`,
                }}
              />
            ) : null}
            {selectedFixedCoordinate ? (
              <div
                className="df-activity-chart-point df-activity-chart-point--fixed absolute"
                style={{
                  left: `${selectedFixedCoordinate.x}%`,
                  top: `${selectedFixedCoordinate.y}%`,
                }}
              />
            ) : null}
            <div
              className="df-activity-chart-tooltip absolute"
              onPointerDown={(event) => event.stopPropagation()}
              onPointerMove={(event) => event.stopPropagation()}
              style={{
                left: `clamp(min(90px, 50%), ${selectedCoordinate.x}%, max(50%, 100% - 90px))`,
                // Keep both tooltip rows readable in the 92px compact plot.
                // At middle-height points, placing it only above/below the
                // point would leave less room than the tooltip needs.
                top:
                  fixedDaily === undefined
                    ? `clamp(4px, calc(${selectedCoordinate.y}% - 68px), max(4px, 100% - 64px))`
                    : "0px",
                maxHeight:
                  fixedDaily === undefined ? "calc(100% - 8px)" : "100%",
              }}
            >
              <div className="df-activity-chart-tooltip-date">
                <FormattedMessage
                  id="codexSecurity.overview.activityChart.inspect.date"
                  defaultMessage="{date} · UTC"
                  description="Date in the point tooltip on the Codex Security overview daily new findings chart. {date} is a locale-formatted discovery date including its year; UTC identifies the time zone."
                  values={{ date: fullDateLabel(selected.date) }}
                />
              </div>
              <div className="df-activity-chart-tooltip-value">
                <span>
                  <span className="df-activity-chart-tooltip-swatch" />
                  <FormattedMessage
                    id="codexSecurity.overview.activityChart.foundLegend"
                    defaultMessage="Found"
                    description="Legend for discoveries in the trend chart."
                  />
                </span>
                <strong>{intl.formatNumber(selected.count)}</strong>
              </div>
              {fixedDaily !== undefined ? (
                <div className="df-activity-chart-tooltip-value">
                  <span>
                    <span className="df-activity-chart-tooltip-swatch df-activity-chart-tooltip-swatch--fixed" />
                    <FormattedMessage
                      id="codexSecurity.overview.dailyTrend.fixedLegend"
                      defaultMessage="Fixed findings"
                      description="Legend for distinct findings marked fixed on each UTC date, across all severities."
                    />
                  </span>
                  <strong>
                    {selected.fixed === undefined
                      ? "—"
                      : intl.formatNumber(selected.fixed)}
                  </strong>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
      <span id={instructionsId} className="sr-only">
        <FormattedMessage
          id="codexSecurity.overview.activityChart.inspect.instructions"
          defaultMessage="Use the arrow keys to inspect each day."
          description="Screen-reader instructions for navigating the daily new findings chart on the Codex Security overview. The arrow keys select a discovery date and announce its count."
        />
      </span>
    </div>
  );
}
