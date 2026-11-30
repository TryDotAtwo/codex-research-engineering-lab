import { WorkbenchSkeleton } from "./layout";

// These placeholders follow the geometry of the loaded sections without
// implying that counts, findings, or chart values are already known.
export function OverviewPipelineSkeleton() {
  return (
    <div
      className="min-w-0 rounded-b-[11px] sm:overflow-x-auto"
      aria-hidden="true"
      inert
    >
      <div className="grid min-w-0 grid-cols-1 sm:min-w-[640px] sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="grid min-h-11 min-w-0 grid-cols-[40px_minmax(0,1fr)] sm:block sm:min-h-0 sm:border-s sm:border-token-border-light sm:first:border-s-0"
          >
            <div className="col-start-2 row-start-1 flex min-w-0 flex-row-reverse items-center justify-between gap-3 px-4 sm:flex-col sm:items-start sm:gap-0.5 sm:py-3">
              <WorkbenchSkeleton className="h-5 w-10 shrink-0 sm:h-8" />
              <WorkbenchSkeleton className="h-4 w-16" />
            </div>
            <WorkbenchSkeleton className="col-start-1 row-start-1 h-11 w-6 justify-self-start rounded-none sm:mt-2 sm:w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function OverviewSeveritySkeleton() {
  return (
    <div className="df-overview-severity-content" aria-hidden="true">
      <WorkbenchSkeleton className="df-overview-severity-strip" />
      <div className="df-overview-severity-list">
        {["w-1/4", "w-2/3", "w-full"].map((width, index) => (
          <div key={index} className="df-overview-severity-row">
            <WorkbenchSkeleton className="df-overview-severity-label h-3 w-16" />
            <div className="df-overview-severity-bar">
              <WorkbenchSkeleton className={`h-full ${width}`} />
            </div>
            <WorkbenchSkeleton className="df-overview-severity-count h-3 w-8 justify-self-end" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function OverviewActivitySkeleton() {
  return (
    <div className="df-overview-activity-plot-frame" aria-hidden="true">
      <div className="relative">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          focusable="false"
          className="pointer-events-none absolute inset-0 size-full text-token-text-tertiary motion-safe:animate-pulse"
        >
          <path
            d="M 0 74 L 12 65 L 22 70 L 33 45 L 43 57 L 53 34 L 64 55 L 74 49 L 85 68 L 100 54 L 100 100 L 0 100 Z"
            fill="currentColor"
            className="opacity-5"
          />
          <path
            d="M 0 74 L 12 65 L 22 70 L 33 45 L 43 57 L 53 34 L 64 55 L 74 49 L 85 68 L 100 54"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            vectorEffect="non-scaling-stroke"
            className="opacity-25"
          />
        </svg>
      </div>
    </div>
  );
}
