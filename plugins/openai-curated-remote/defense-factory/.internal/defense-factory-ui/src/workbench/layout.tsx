import { LoadingIndicator as Spinner } from "@oai/ds/ui/indicator";
import { TriangleExclamationErrorWarning } from "@oai/ds/icons/triangle-exclamation-error-warning";
import { workbenchStyles } from "./styles";
import { Badge, type BadgeProps } from "@oai/ds/ui/badge";
import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { FormattedMessage } from "react-intl";

export const WorkbenchToolbar = ({
  children,
  compactOnMobile = false,
}: {
  children: ReactNode;
  compactOnMobile?: boolean;
}) => {
  "use forget";
  return (
    <div className={clsx("df-toolbar", compactOnMobile && "df-toolbar-compact")}>
      {children}
    </div>
  );
};

export function WorkbenchTableContainer({
  fullWidth = true,
  className,
  ...props
}: ComponentProps<"div"> & { fullWidth?: boolean }) {
  return (
    <div
      {...props}
      className={clsx(
        workbenchStyles.table,
        fullWidth && [
          "-mx-(--df-page-inset) rounded-none! border-x-0!",
          "[&>.df-mobile-cards]:mx-(--df-page-inset) [&>.df-table-footer]:px-(--df-page-inset)!",
          "[&_th]:font-normal! [&_th_button]:font-normal! sm:[&_th]:bg-token-bg-primary!",
          "sm:[&_:is(th,td):first-child]:ps-(--df-page-inset)! sm:[&_td:last-child]:pe-(--df-page-inset)! lg:[&_th:last-child]:pe-(--df-page-inset)!",
        ],
        className,
      )}
    />
  );
}

export const WorkbenchTableFooter = ({
  summary,
  hidden,
  children,
}: {
  summary: ReactNode;
  hidden?: boolean;
  children?: ReactNode;
}) => {
  "use forget";
  if (hidden) return null;
  return (
    <div className="df-table-footer">
      <div>{summary}</div>
      {children ? (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      ) : null}
    </div>
  );
};

export const WorkbenchState = ({
  children,
  title,
  illustration,
  loading = false,
  variant = "panel",
  tone = "neutral",
  action,
}: {
  children?: ReactNode;
  title?: ReactNode;
  illustration?: ReactNode;
  loading?: boolean;
  variant?: "inline" | "table" | "panel" | "card";
  tone?: "neutral" | "danger";
  action?: ReactNode;
}) => {
  "use forget";
  const message =
    children ??
    (loading ? (
      <FormattedMessage
        id="codex.security.workbench.state.loading.label"
        defaultMessage="Loading…"
        description="Short, reassuring loading status beside a spinner in a Codex Security operations-workspace table or detail panel when a more specific loading message is not available. It is announced to screen-reader users while the requested content is being fetched."
      />
    ) : null);
  const icon = loading ? (
    <Spinner
      className={[
        "text-token-text-tertiary h-4 w-4 shrink-0",
        variant === "inline" && "mt-0.5",
      ]
        .flat()
        .filter(Boolean)
        .join(" ")}
    />
  ) : tone === "danger" ? (
    <TriangleExclamationErrorWarning
      className="h-5 w-5 shrink-0 text-danger"
      aria-hidden="true"
    />
  ) : null;

  return (
    <div
      className={[
        "flex gap-3 text-[14px] leading-5",
        tone === "danger"
          ? "rounded-xl border border-text-danger/20 bg-text-danger/5 text-danger-soft"
          : "text-token-text-secondary",
        variant === "inline"
          ? tone === "danger"
            ? "items-start p-4"
            : "items-start py-2"
          : "items-center justify-center p-6 text-center",
        variant === "table" && "min-h-40 w-full",
        variant === "panel" && "min-h-48",
        variant === "card" && "rounded-[12px] border border-token-border-light",
      ]
        .flat()
        .filter(Boolean)
        .join(" ")}
      role={tone === "danger" ? "alert" : "status"}
    >
      {variant !== "inline" ? icon : null}
      <div
        className={[
          "min-w-0",
          variant === "inline"
            ? "flex flex-1 flex-wrap items-center gap-x-4 gap-y-2"
            : variant === "card"
              ? "space-y-3"
              : "space-y-2",
        ]
          .flat()
          .filter(Boolean)
          .join(" ")}
      >
        {illustration}
        <div
          className={[
            "min-w-0",
            variant === "inline" && "flex flex-1 basis-48 items-start gap-3",
          ]
            .flat()
            .filter(Boolean)
            .join(" ")}
        >
          {variant === "inline" ? icon : null}
          <div
            className={[
              "min-w-0",
              variant === "inline" && tone === "danger"
                ? "space-y-1"
                : variant === "card"
                  ? "space-y-0.5"
                  : "space-y-2",
            ].join(" ")}
          >
            {title ? (
              <h2
                className={
                  tone === "danger"
                    ? "text-base font-semibold"
                    : variant === "card"
                      ? "text-[16px] leading-6 font-medium text-token-text-primary"
                      : workbenchStyles.sectionTitle
                }
              >
                {title}
              </h2>
            ) : null}
            {message ? <div>{message}</div> : null}
          </div>
        </div>
        {action ? (
          <div
            className={
              variant === "inline"
                ? "ms-auto max-w-full shrink-0"
                : variant === "card"
                  ? undefined
                  : "pt-1"
            }
          >
            {action}
          </div>
        ) : null}
      </div>
    </div>
  );
};

const WORKBENCH_BADGE_COLORS = {
  success: "success",
  danger: "danger",
  warning: "warning",
  info: "info",
  purple: "discovery",
  neutral: "secondary",
  muted: "secondary",
  critical: "danger",
  high: "warning",
  medium: "warning",
  low: "success",
  informational: "info",
} as const satisfies Record<string, NonNullable<BadgeProps["color"]>>;

export type WorkbenchStatusBadgeVariant = keyof typeof WORKBENCH_BADGE_COLORS;

export const WorkbenchStatusBadge = ({
  variant,
  icon,
  label,
  children,
}: {
  variant: WorkbenchStatusBadgeVariant;
  icon?: ReactNode;
  label?: string;
  children: ReactNode;
}) => {
  "use forget";
  return (
    <div
      className="puik-root inline-flex w-fit max-w-full shrink-0"
      title={label}
    >
      <Badge
        className={`df-status-badge max-w-full${
          variant === "medium" ? " df-finding-severity-medium" : ""
        }`}
        color={WORKBENCH_BADGE_COLORS[variant]}
        variant="soft"
        size="sm"
      >
        {icon}
        {label ? (
          <span className="sr-only">
            <FormattedMessage
              id="codexSecurity.workbench.badge.accessibleLabel"
              defaultMessage="{label}: "
              description="Screen-reader prefix before a metadata badge value. The label identifies what the value represents, such as Repository or Started."
              values={{ label }}
            />
          </span>
        ) : null}
        {children}
      </Badge>
    </div>
  );
};

export function WorkbenchLoading({
  children,
  label,
}: {
  children: ReactNode;
  label?: ReactNode;
}) {
  return (
    <div>
      <span role="status" className="sr-only">
        {label ?? (
          <FormattedMessage
            id="codex.security.workbench.state.loading.label"
            defaultMessage="Loading…"
            description="Short, reassuring loading status beside a spinner in a Codex Security operations-workspace table or detail panel when a more specific loading message is not available. It is announced to screen-reader users while the requested content is being fetched."
          />
        )}
      </span>
      <div aria-busy="true">{children}</div>
    </div>
  );
}

/** Decorative placeholder; the containing section supplies its loading status. */
export function WorkbenchSkeleton({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block max-w-full rounded bg-token-bg-tertiary motion-safe:animate-pulse ${className}`}
    />
  );
}
