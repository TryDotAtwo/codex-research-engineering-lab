import { Tooltip } from "@oai/ds/ui/tooltip";
import { useRef, useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { WorkbenchButton as Button } from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";

export function RequestState({
  error,
  retry,
  children,
}: {
  error?: Error | null;
  retry?: () => unknown;
  children?: ReactNode;
}) {
  if (error) return <RequestError retry={retry}>{children}</RequestError>;
  return (
    <div
      className="flex items-center gap-3 py-2 text-sm text-secondary"
      role="status"
    >
      <FormattedMessage
        id="defenseFactory.plugin.loading"
        defaultMessage="Loading…"
        description="Security data is loading"
      />
    </div>
  );
}

export function RequestError({
  children,
  retry,
  retrying = false,
}: {
  children?: ReactNode;
  retry?: () => unknown;
  retrying?: boolean;
}) {
  return (
    <div className="df-request-error" role="status" aria-busy={retrying}>
      <div className="min-w-0">
        {children ?? (
          <FormattedMessage
            id="defenseFactory.request.error.generic"
            defaultMessage="Something went wrong. Please try again."
            description="Fallback for a failed Security request. Technical service errors are not displayed."
          />
        )}
      </div>
      {retry ? <RequestRetry retry={retry} retrying={retrying} /> : null}
    </div>
  );
}

export function RequestRetry({
  retry,
  retrying = false,
  children,
  description,
  loadingStyle,
}: {
  retry: () => unknown;
  retrying?: boolean;
  children?: ReactNode;
  description?: ReactNode;
  loadingStyle?: "spinner" | "skeleton";
}) {
  const intl = useIntl();
  const pending = useRef(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const busy = retrying || isRetrying;
  const label = intl.formatMessage({
    id: "defenseFactory.request.retry.label",
    defaultMessage: "Retry",
    description:
      "Accessible label and fallback tooltip for the icon button that retries a failed Security request without changing its scope or filters.",
  });
  return (
    <Tooltip content={description ?? children ?? label}>
      <Button
        className="df-request-retry"
        color="ghostSecondary"
        size="iconCircleSm"
        aria-label={label}
        aria-busy={busy}
        loading={busy}
        loadingStyle={loadingStyle}
        disabled={busy}
        onClick={async () => {
          if (pending.current || busy) return;
          pending.current = true;
          setIsRetrying(true);
          try {
            await retry();
          } catch {
            return;
          } finally {
            pending.current = false;
            setIsRetrying(false);
          }
        }}
      >
        <WorkbenchIcon name="refresh" />
      </Button>
    </Tooltip>
  );
}
