import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

import { RequestRetry } from "../ui";
import { WorkbenchState } from "./layout";

export function OverviewEmptyCard({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <WorkbenchState
      variant="card"
      illustration={
        <span
          className="mx-auto flex size-10 items-center justify-center rounded-[12px] bg-token-bg-tertiary text-token-text-primary"
          aria-hidden
        >
          {icon}
        </span>
      }
      title={title}
      action={action}
    >
      {children}
    </WorkbenchState>
  );
}

export type OverviewRecovery = { retry: () => unknown; retrying: boolean };

export function overviewRecovery(query: {
  error: unknown;
  isFetching: boolean;
  refetch: () => unknown;
}): OverviewRecovery | undefined {
  return query.error
    ? { retry: query.refetch, retrying: query.isFetching }
    : undefined;
}

export function OverviewUnavailable({
  recovery,
  showLabel = false,
}: {
  recovery?: OverviewRecovery;
  showLabel?: boolean;
}) {
  return (
    <span
      role="status"
      className="flex min-h-40 items-center justify-center gap-2 text-sm text-tertiary"
    >
      <span className={recovery && !showLabel ? "sr-only" : undefined}>
        <FormattedMessage
          id="codexSecurity.overview.error.unavailable"
          defaultMessage="Data unavailable"
          description="Placeholder within a failed overview metric or chart, distinct from a zero count or an empty successful result."
        />
      </span>
      {recovery ? <RequestRetry {...recovery} /> : null}
    </span>
  );
}
