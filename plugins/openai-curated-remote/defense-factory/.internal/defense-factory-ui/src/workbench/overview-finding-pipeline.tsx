import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
} from "react";
import { FormattedMessage, FormattedNumber, useIntl } from "react-intl";

import { AppLink } from "../link";
import { STATUS_MESSAGES } from "./messages";
import { OverviewPipelineSkeleton } from "./overview-loading";
import { OverviewLoadingTransition } from "./overview-loading-transition";
import { getOverviewApiRange, type OverviewDateRange } from "../overview-dates";
import { PipelinePeriodControls } from "./pipeline-period-controls";
import type { FindingStatus } from "./types";

const MAIN_STATUSES: FindingStatus[] = [
  "new",
  "triaged",
  "in_progress",
  "fixed",
];

// Keep nonzero stages legible without changing their displayed counts. The
// ribbon is 32px high at the default text size, so 1/16 is 2px at its center.
function displayThickness(count: number, largest: number) {
  return count > 0 ? Math.max(count / largest, 1 / 16) : count / largest;
}

// Counts are measured at column centers. A shared, proportional boundary
// keeps the segments continuous and lets both neighbors taper smoothly to zero.
function ribbonStyles(previous: number, current: number, next: number) {
  const join = (a: number, b: number) =>
    a + b === 0 ? 0 : (2 * a * b) / (a + b);
  const left = join(previous, current);
  const right = join(current, next);
  const points = Array.from({ length: 33 }, (_, index) => {
    const x = index / 32;
    const t = x < 0.5 ? x * 2 : (x - 0.5) * 2;
    const start = x < 0.5 ? left : current;
    const end = x < 0.5 ? current : right;
    const thickness = start + (end - start) * t * t * (3 - 2 * t);
    return { x: x * 100, top: 100 - thickness * 100 };
  });
  const horizontal = (rtl: boolean) => {
    const edge = points.map(
      ({ x, top }) => `${rtl ? 100 - x : x}% ${top.toFixed(3)}%`,
    );
    if (rtl) edge.reverse();
    return `polygon(${edge.join(", ")}, 100% 100%, 0% 100%)`;
  };
  // On phones only the trailing edge tapers as stage counts change.
  const trailingEdge = points.map(
    ({ x, top }) => `${(100 - top).toFixed(3)}% ${x}%`,
  );
  return {
    "--df-pipeline-clip": horizontal(false),
    "--df-pipeline-clip-rtl": horizontal(true),
    "--df-pipeline-clip-vertical": `polygon(0% 0%, ${trailingEdge.join(", ")}, 0% 100%)`,
  } as CSSProperties;
}

// Some browsers leave a partially visible link clipped when it receives focus.
// Adjust only this scroller, and only for keyboard-visible focus.
function keepFocusedLinkVisible(event: FocusEvent<HTMLDivElement>) {
  const link = event.target;
  if (!(link instanceof HTMLAnchorElement)) return;
  try {
    if (!link.matches(":focus-visible")) return;
  } catch {
    // Older hosts may not recognize the focus-visible selector.
    return;
  }

  const scroller = event.currentTarget;
  if (scroller.scrollWidth <= scroller.clientWidth) return;
  const focusTarget =
    link.querySelector<HTMLElement>("[data-finding-status-label]") ?? link;
  const linkBounds = focusTarget.getBoundingClientRect();
  const viewportBounds = scroller.getBoundingClientRect();
  const inset = 4;
  let offset = 0;
  if (linkBounds.width > viewportBounds.width - inset * 2) {
    offset =
      getComputedStyle(scroller).direction === "rtl"
        ? linkBounds.right - viewportBounds.right + inset
        : linkBounds.left - viewportBounds.left - inset;
  } else if (linkBounds.left < viewportBounds.left + inset) {
    offset = linkBounds.left - viewportBounds.left - inset;
  } else if (linkBounds.right > viewportBounds.right - inset) {
    offset = linkBounds.right - viewportBounds.right + inset;
  }
  if (offset !== 0) scroller.scrollLeft += offset;
}

export function OverviewFindingPipeline({
  counts,
  canonical = false,
  repositories,
  dateRange,
  onDateRangeChange,
  error,
  refreshError,
}: {
  counts: Record<FindingStatus, number> | undefined;
  canonical?: boolean;
  repositories: string[];
  dateRange: OverviewDateRange | undefined;
  onDateRangeChange: (range: OverviewDateRange | undefined) => void;
  error?: ReactNode;
  refreshError?: ReactNode;
}) {
  const intl = useIntl();
  const headingId = useId();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [reservedScrollbar, setReservedScrollbar] = useState(false);
  const largestCount = counts
    ? Math.max(1, ...MAIN_STATUSES.map((status) => counts[status]))
    : 1;
  const hasPipeline = counts !== undefined && !error;

  // A classic horizontal scrollbar sits between the ribbon and card border.
  // Only add an inner edge when that scrollbar actually reserves space.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !hasPipeline) return;
    const update = () =>
      setReservedScrollbar(scroller.offsetHeight > scroller.clientHeight);
    update();
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(update);
    observer?.observe(scroller);
    if (scroller.firstElementChild)
      observer?.observe(scroller.firstElementChild);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [hasPipeline]);

  function findingUrl(status: FindingStatus) {
    const params = new URLSearchParams({ status });
    if (dateRange) {
      const { start_at, end_at } = getOverviewApiRange(dateRange);
      params.set("start_at", start_at);
      params.set("end_at", end_at);
    }
    if (repositories.length > 0) {
      params.set(canonical ? "repo_id" : "repo", repositories.join(","));
    }
    return `/findings?${params}`;
  }

  return (
    <section
      className="min-w-0 rounded-[12px] border border-token-border-light"
      aria-labelledby={headingId}
      aria-busy={counts === undefined && !error}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-4">
        <h3
          id={headingId}
          className="m-0 text-[16px] leading-6 font-medium text-token-text-primary"
        >
          <FormattedMessage
            id="codexSecurity.overview.findingPipeline.title"
            defaultMessage="Finding status"
            description="Title of the flow diagram of current finding statuses."
          />
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex size-7 shrink-0 items-center justify-center">
            {refreshError}
          </span>
          <PipelinePeriodControls
            value={dateRange}
            onChange={onDateRangeChange}
          />
        </div>
      </div>
      <OverviewLoadingTransition
        className="df-overview-loading-transition--pipeline"
        loading={counts === undefined && !error}
        skeleton={<OverviewPipelineSkeleton />}
      >
        {error ? (
          <div className="h-44 sm:h-[126px] [&>*]:min-h-full">{error}</div>
        ) : counts !== undefined ? (
          <div
            className="rounded-b-[11px] max-sm:overflow-clip sm:overflow-x-auto"
            ref={scrollerRef}
            data-reserved-scrollbar={reservedScrollbar ? "true" : undefined}
            onFocus={keepFocusedLinkVisible}
          >
            <div className="sm:min-w-[640px]">
              <ul className="df-pipeline-stages m-0 grid list-none grid-cols-4 grid-rows-[auto_8px_44px] p-0 not-supports-[grid-template-rows:subgrid]:grid-rows-[auto]">
                {MAIN_STATUSES.map((status, index) => {
                  const count = counts[status];
                  const previousStatus = MAIN_STATUSES[index - 1] ?? status;
                  const nextStatus = MAIN_STATUSES[index + 1] ?? status;
                  return (
                    <li
                      key={status}
                      className={`group/stage row-span-3 grid min-w-0 grid-rows-subgrid border-s border-token-border-light first:border-s-0 not-supports-[grid-template-rows:subgrid]:relative not-supports-[grid-template-rows:subgrid]:row-auto not-supports-[grid-template-rows:subgrid]:grid-rows-[minmax(max-content,1fr)_auto_44px] ${reservedScrollbar ? "shadow-[inset_0_-1px_var(--color-border)]" : ""}`}
                    >
                      <AppLink
                        to={findingUrl(status)}
                        className="group/pipeline-link col-start-1 row-span-3 row-start-1 grid min-w-0 grid-rows-subgrid text-token-text-secondary no-underline focus-visible:outline-none not-supports-[grid-template-rows:subgrid]:row-span-1 not-supports-[grid-template-rows:subgrid]:block not-supports-[grid-template-rows:subgrid]:before:absolute not-supports-[grid-template-rows:subgrid]:before:inset-0 not-supports-[grid-template-rows:subgrid]:before:content-['']"
                      >
                        <span
                          data-finding-status-label
                          className="row-start-1 flex w-max min-w-0 max-w-full flex-col items-start justify-self-start gap-0.5 px-4 py-3 group-first/stage:ps-5 group-focus-visible/pipeline-link:rounded-[4px] group-focus-visible/pipeline-link:outline-2 group-focus-visible/pipeline-link:-outline-offset-2 group-focus-visible/pipeline-link:outline-[var(--color-ring)]"
                        >
                          <span
                            className={`max-w-full text-[24px] leading-8 break-all tabular-nums ${count === 0 ? "text-token-text-tertiary" : "text-token-text-primary"}`}
                          >
                            <FormattedNumber value={count} />
                          </span>
                          <span className="max-w-full text-[12px] leading-4 break-words group-hover/pipeline-link:text-token-text-primary group-hover/pipeline-link:underline">
                            {intl.formatMessage(STATUS_MESSAGES[status])}
                          </span>
                        </span>
                        {count > 0 ? (
                          <span
                            className={`relative row-start-3 h-8 origin-bottom self-end overflow-clip [clip-path:var(--df-pipeline-clip)] motion-safe:transition-transform motion-safe:duration-[180ms] motion-safe:ease-[ease] motion-safe:group-hover/pipeline-link:[transform:scaleY(1.08)] motion-safe:group-focus-visible/pipeline-link:[transform:scaleY(1.08)] rtl:[clip-path:var(--df-pipeline-clip-rtl)] not-supports-[grid-template-rows:subgrid]:absolute not-supports-[grid-template-rows:subgrid]:inset-x-0 not-supports-[grid-template-rows:subgrid]:bottom-0 ${status === "in_progress" ? "bg-[var(--df-pipeline-blue)]" : status === "fixed" ? "bg-[var(--df-pipeline-green)]" : "bg-[var(--df-pipeline-neutral)]"}`}
                            aria-hidden="true"
                            style={ribbonStyles(
                              displayThickness(
                                counts[previousStatus],
                                largestCount,
                              ),
                              displayThickness(count, largestCount),
                              displayThickness(counts[nextStatus], largestCount),
                            )}
                          >
                            {status === "in_progress" ? (
                              // Preserve the Figma streak spacing and keep its overscan clipped.
                              <span
                                className="absolute top-[-22.804313926px] left-[-68.231731279px] aspect-square w-[calc(66%+105.14941px)] origin-top-left bg-[url('./workbench/assets/pipeline-streaks.svg')] bg-repeat opacity-[0.12] [transform:matrix(0.759951,-0.613854,0.759951,0.613854,0,0)] motion-safe:animate-finding-status-streak"
                              />
                            ) : null}
                          </span>
                        ) : null}
                      </AppLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        ) : null}
      </OverviewLoadingTransition>
    </section>
  );
}
