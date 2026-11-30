import {
  createContext,
  useContext,
  useId,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { ChevronDown } from "@oai/ds/icons/chevron-down";
import { ChevronUp } from "@oai/ds/icons/chevron-up";
import { Button } from "@oai/ds/ui/button";
import { FormattedMessage, useIntl } from "react-intl";

import { DateTime } from "../ui";
import { DetailBreadcrumbs } from "./breadcrumbs";
import { FindingStatusBadge } from "./finding-badges";
import type { FindingStatus } from "./types";

import "./finding-detail.css";
import "./finding-detail-layout.css";

// Embedded report sections sit below Technical analysis and can omit prose
// already displayed in the canonical overview. Standalone reports show it all.
export const EmbeddedFindingReportContext = createContext<{
  summary?: string;
  remediation?: string;
  confidenceTarget?: ConfidenceExplanationTarget;
} | null>(null);

export type ConfidenceExplanationTarget = {
  id: string;
  field: "rationale" | "why";
};

export function FindingReportHeading({
  nested = false,
  children,
  className,
}: {
  nested?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const embedded = useContext(EmbeddedFindingReportContext);
  const section = embedded ? "h3" : "h2";
  const subsection = embedded ? "h4" : "h3";
  const Heading = nested ? subsection : section;
  const roleClass = nested
    ? "df-finding-report-subheading"
    : "df-finding-report-heading";
  return (
    <Heading className={className ? `${roleClass} ${className}` : roleClass}>
      {children}
    </Heading>
  );
}

export function FindingSupportingSection({
  title,
  collapsible = false,
  busy,
  open,
  onOpenChange,
  detailsRef,
  id,
  children,
}: {
  title: ReactNode;
  collapsible?: boolean;
  busy?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  detailsRef?: ComponentProps<"details">["ref"];
  id?: string;
  children: ReactNode;
}) {
  const headingId = useId();
  if (collapsible)
    return (
      <details
        id={id}
        ref={detailsRef}
        className="df-finding-disclosure"
        aria-busy={busy}
        open={open}
        onToggle={
          onOpenChange && ((event) => onOpenChange(event.currentTarget.open))
        }
      >
        <summary
          onClick={(event) => {
            // Animate user toggles. Restored reports need their full height for scroll restoration.
            event.currentTarget
              .closest("details")
              ?.setAttribute("data-animate", "");
            if (onOpenChange && open !== undefined) {
              event.preventDefault();
              onOpenChange(!open);
            }
          }}
        >
          <h2>
            {title}
            <ChevronDown aria-hidden />
          </h2>
        </summary>
        <div className="min-w-0 space-y-3 pb-4">{children}</div>
      </details>
    );
  return (
    <section
      className="min-w-0 space-y-2"
      aria-labelledby={headingId}
      aria-busy={busy}
    >
      <h2
        id={headingId}
        className="text-xs font-normal uppercase text-secondary"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

export function FindingDetailLayout({
  heading,
  primaryProperties,
  properties,
  children,
}: {
  heading: ReactNode;
  primaryProperties: ReactNode;
  properties?: ReactNode;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  return (
    <div className="df-finding-detail-grid df-finding-layout">
      <div className="df-finding-layout-heading">{heading}</div>
      <aside className="df-finding-properties" data-expanded={expanded}>
        <div className="df-finding-properties-primary">{primaryProperties}</div>
        {properties && (
          <>
            <div id={detailsId} className="df-finding-properties-details">
              {properties}
            </div>
            <Button
              type="button"
              className="df-finding-properties-toggle"
              color="primary"
              variant="outline"
              size="sm"
              pill
              aria-expanded={expanded}
              aria-controls={detailsId}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? (
                <FormattedMessage
                  id="defenseFactory.finding.details.less"
                  defaultMessage="Show less"
                  description="Collapse additional finding properties on a narrow screen."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.finding.details.more"
                  defaultMessage="Show details"
                  description="Expand additional finding properties on a narrow screen."
                />
              )}
              {expanded ? <ChevronUp /> : <ChevronDown />}
            </Button>
          </>
        )}
      </aside>
      <div className="df-finding-detail-main">{children}</div>
    </div>
  );
}

// Keep scroll destinations clear of wrapped or resized toolbar controls.
function measureStickyToolbar(toolbar: HTMLDivElement | null) {
  const detail = toolbar?.parentElement;
  if (!toolbar || !detail) return;
  const measure = () =>
    detail.style.setProperty(
      "--df-finding-toolbar-height",
      `${toolbar.offsetHeight}px`,
    );
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(toolbar, { box: "border-box" });
  return () => {
    observer.disconnect();
    detail.style.removeProperty("--df-finding-toolbar-height");
  };
}

export function FindingDetailToolbar({
  actions,
  parent,
  sticky = false,
  title,
}: {
  actions?: ReactNode;
  parent?: ComponentProps<typeof DetailBreadcrumbs>["parent"];
  sticky?: boolean;
  title?: string | null;
}) {
  const intl = useIntl();
  const label =
    title ??
    intl.formatMessage({
      id: "codex.security.workbench.navigation.finding_detail.label",
      defaultMessage: "Finding",
      description:
        "Current-page breadcrumb label for a Security finding detail.",
    });
  return (
    <div
      className="df-finding-detail-toolbar"
      ref={sticky ? measureStickyToolbar : undefined}
    >
      <DetailBreadcrumbs
        collection="findings"
        parent={parent}
        label={label}
        title={label}
        wrapLabel
      />
      <div className="df-finding-detail-actions">{actions}</div>
    </div>
  );
}

export function FindingDetailHeading({
  title,
  status,
  updatedAt,
  statusBadge,
}: {
  title?: string;
  status?: FindingStatus;
  updatedAt?: string;
  statusBadge?: ReactNode;
}) {
  return (
    <header className="df-finding-detail-heading">
      <div className="df-finding-detail-title">
        <h1>
          {title ?? (
            <FindingSkeleton className="h-5 w-[min(360px,55vw)] rounded-xs" />
          )}
        </h1>
        {statusBadge ??
          (status ? (
            <FindingStatusBadge status={status} density="compact" />
          ) : (
            <FindingSkeleton className="h-5 w-12 rounded-xs" />
          ))}
      </div>
      <p className="df-finding-updated">
        {updatedAt ? (
          <FormattedMessage
            id="defenseFactory.finding.updatedAt"
            defaultMessage="Updated {date}"
            description="The last update time of this finding."
            values={{ date: <DateTime value={updatedAt} /> }}
          />
        ) : (
          <FindingSkeleton className="h-3 w-40 rounded-xs" />
        )}
      </p>
    </header>
  );
}

export function FindingMetadataRow({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="df-finding-metadata-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function FindingSkeleton({
  className = "h-4 w-full rounded-xs",
}: {
  className?: string;
}) {
  return (
    <span
      className={`inline-block max-w-full bg-secondary-soft align-middle motion-safe:animate-pulse ${className}`}
      aria-hidden="true"
    />
  );
}
