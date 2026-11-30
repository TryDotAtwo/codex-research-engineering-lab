import type { ReactNode } from "react";

import "./overview-layout.css";

// Keep both layers mounted so the skeleton can fade out as data arrives.
// Ready content is rendered immediately and cached data never re-enters loading.
export function OverviewLoadingTransition({
  loading,
  skeleton,
  children,
  className = "",
}: {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`df-overview-loading-transition ${className}`}
      data-loading={loading}
    >
      <div className="df-overview-loading-skeleton" aria-hidden="true" inert>
        {skeleton}
      </div>
      <div className="df-overview-loading-content">{children}</div>
    </div>
  );
}
