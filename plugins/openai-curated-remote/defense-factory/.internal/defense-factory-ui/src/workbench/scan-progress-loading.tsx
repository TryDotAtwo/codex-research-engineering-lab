import { WorkbenchSkeleton } from "./layout";
import "./scan-progress-card.css";

/** Decorative initial state; the containing page announces that the scan is loading. */
export function ScanProgressCardSkeleton({
  stepCount = 4,
}: {
  stepCount?: 4 | 6;
}) {
  return (
    <div
      className="df-scan-progress-card df-scan-progress-card-skeleton"
      aria-hidden="true"
    >
      <div className="df-scan-progress-card-heading">
        <WorkbenchSkeleton className="h-6 w-64" />
        <WorkbenchSkeleton className="h-6 w-28 rounded-full" />
      </div>
      <div className="df-scan-progress-card-metadata">
        {["w-32", "w-36", "w-44", "w-28", "w-24"].map((width) => (
          <WorkbenchSkeleton key={width} className={`h-4 ${width}`} />
        ))}
      </div>
      <ol className="df-scan-progress-steps">
        {Array.from({ length: stepCount }, (_, step) => (
          <li key={step} className="df-scan-progress-step">
            <span className="df-scan-progress-marker">
              <WorkbenchSkeleton className="h-5 w-5 rounded-full" />
            </span>
            <div className="df-scan-progress-step-copy flex flex-col items-center [@media(max-width:600px)]:items-start">
              <WorkbenchSkeleton className="h-5 w-28" />
              {step === 1 ? (
                <div className="mt-1 flex flex-col items-center gap-1 [@media(max-width:600px)]:items-start">
                  <WorkbenchSkeleton className="h-3 w-40" />
                  <WorkbenchSkeleton className="h-3 w-24" />
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
