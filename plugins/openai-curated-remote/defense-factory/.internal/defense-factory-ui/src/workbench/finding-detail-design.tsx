import { Check } from "@oai/ds/icons/check";
import { Copy } from "@oai/ds/icons/copy";
import { Document } from "@oai/ds/icons/document";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { copyText } from "../client";
import type { DefenseFactoryResponse } from "../contract";
import { ExternalLink } from "../link";
import { Report, repositoryLabel } from "../ui";
import { WorkbenchDaybreakIcon } from "./icons";
import { FindingMetadataRow } from "./finding-detail-layout";
import { locationLabel, savedRepositoryHref } from "./findings-utils";
import { OBSERVATION_PROVIDER } from "./messages";
import "./finding-detail-design.css";

type Finding = Pick<
  DefenseFactoryResponse<"canonical_findings_get">,
  "id" | "title" | "repo_id" | "created_at" | "summary"
> & {
  resolution_reason?: string | null;
  resolution_set_by_email?: string | null;
};
type Observation = DefenseFactoryResponse<"findings_get">;
type CanonicalFinding = DefenseFactoryResponse<"canonical_findings_get">;
type FindingLocation = CanonicalFinding["locations"][number];

function observationRepositoryHref(observation: Observation) {
  const href = savedRepositoryHref(observation.repo_url);
  // Commit and PR reports may contain a clone URL. Other producers already normalize it.
  return observation.source.kind === "commit_scan" ||
    observation.source.kind === "pr_review"
    ? href?.replace(/\.git$/, "")
    : href;
}

function CanonicalLocation({
  location,
  observation,
  sourcePanelId,
  onViewEvidence,
}: {
  location: FindingLocation;
  observation?: Observation;
  sourcePanelId: string;
  onViewEvidence?: () => void;
}) {
  const content = (
    <>
      <Document aria-hidden="true" className="size-3.5 shrink-0" />
      <code>{formatObservedLocation(location)}</code>
    </>
  );
  if (onViewEvidence) {
    return (
      <button
        type="button"
        className="df-affected-area-pill"
        aria-controls={sourcePanelId}
        onClick={onViewEvidence}
      >
        {content}
      </button>
    );
  }
  // Only link to a repository revision when the observation records these lines.
  const observedHere = observation?.locations?.some(
    (item) =>
      item.path === location.path &&
      (item.start_line ?? null) === (location.start_line ?? null) &&
      (item.end_line ?? item.start_line ?? null) ===
        (location.end_line ?? location.start_line ?? null),
  );
  const href = observedHere && observedFileHref(location, observation);
  return href ? (
    <ExternalLink href={href} className="df-affected-area-pill">
      {content}
    </ExternalLink>
  ) : (
    <span className="df-affected-area-pill">{content}</span>
  );
}

type ObservedLocation = {
  path: string;
  start_line?: number | null;
  end_line?: number | null;
};

export function formatObservedLocation(location: ObservedLocation) {
  const { start_line, end_line } = location;
  const hasRange =
    start_line != null && end_line != null && end_line > start_line;
  return locationLabel(location) + (hasRange ? `–${end_line}` : "");
}

function observedFileHref(
  location: ObservedLocation,
  observation?: Observation,
) {
  const { path, start_line, end_line } = location;
  const revision = observation?.observed_revision;
  const repository = observation && observationRepositoryHref(observation);
  const segments = path.split("/");
  if (
    !revision ||
    !/^(?:[\da-f]{40}|[\da-f]{64})$/i.test(revision) ||
    !repository ||
    segments.some((part) => !part || part === "." || part === "..")
  )
    return;
  const hasRange =
    start_line != null && end_line != null && end_line > start_line;
  const anchor = start_line
    ? `#L${start_line}${hasRange ? `-L${end_line}` : ""}`
    : "";
  return `${repository}/blob/${revision}/${segments.map(encodeURIComponent).join("/")}${anchor}`;
}

export function ObservedFileLocation({
  location,
  observation,
  children,
}: {
  location: ObservedLocation;
  observation?: Observation;
  children?: ReactNode;
}) {
  const content = <code>{children ?? formatObservedLocation(location)}</code>;
  const href = observedFileHref(location, observation);
  return href ? (
    <ExternalLink href={href} className="underline underline-offset-2">
      {content}
    </ExternalLink>
  ) : (
    content
  );
}

export function CanonicalFindingHeading({
  finding,
  observation,
}: {
  finding: CanonicalFinding;
  observation?: Observation;
}) {
  const repository = observation && observationRepositoryHref(observation);
  const detectedAt =
    observation?.source.kind === "repository_scan" ||
    observation?.source.kind === "pr_review"
      ? observation.created_at
      : undefined;
  return (
    <header className="df-finding-design-heading">
      <FindingTitle title={finding.title} />
      <p className="df-canonical-finding-context">
        <FindingId key={finding.id} id={finding.id} />
        <span aria-hidden="true"> · </span>
        <span className="inline-block max-w-full">
          {repository?.slice("https://github.com/".length) || finding.repo_id}
        </span>
        <span aria-hidden="true"> · </span>
        <span className="whitespace-nowrap">
          {detectedAt ? (
            <FormattedMessage
              id="defenseFactory.canonical.detected"
              defaultMessage="Detected"
              description="Date the representative repository scan or pull request review recorded the finding."
            />
          ) : (
            <RecordedLabel />
          )}{" "}
          <FindingDate value={detectedAt ?? finding.created_at} />
        </span>
      </p>
    </header>
  );
}

function FindingId({ id }: { id: string }) {
  const intl = useIntl();
  const idText = useRef<HTMLSpanElement>(null);
  const { mutate, isPending, isSuccess, isError, reset } = useMutation({
    mutationFn: () => copyText(id),
    onError: () => {
      const value = idText.current;
      if (value && value.parentElement === value.ownerDocument.activeElement) {
        value.ownerDocument.getSelection()?.selectAllChildren(value);
      }
    },
  });
  useEffect(() => {
    if (!isSuccess) return;
    const timeout = setTimeout(reset, 2_000);
    return () => clearTimeout(timeout);
  }, [isSuccess, reset]);
  const label = intl.formatMessage(
    {
      id: "defenseFactory.canonical.copyIdWithValue",
      defaultMessage: "Copy finding ID {id}",
      description:
        "Accessible name for the button displaying and copying a full finding identifier.",
    },
    { id },
  );
  const feedback = isSuccess
    ? intl.formatMessage({
        id: "defenseFactory.canonical.idCopied",
        defaultMessage: "Finding ID copied",
        description: "Confirmation after copying the finding identifier.",
      })
    : isError
      ? intl.formatMessage({
          id: "defenseFactory.canonical.idCopyFailed",
          defaultMessage:
            "Couldn’t copy the finding ID. Copy the ID text manually or try again.",
          description: "Clipboard error when copying the finding identifier.",
        })
      : null;
  return (
    <>
      <span className="inline-flex max-w-full items-center gap-1 align-middle">
        <span>
          <FormattedMessage
            id="defenseFactory.canonical.idLabel"
            defaultMessage="ID:"
            description="Label before the full finding identifier."
          />
        </span>
        <Tooltip content={feedback ?? label}>
          <button
            type="button"
            className="interactive-button inline-flex min-h-6 min-w-0 items-center gap-0.5 rounded-sm text-start text-secondary hover:text-default"
            aria-label={label}
            aria-disabled={isPending || undefined}
            onClick={() => {
              if (!isPending) mutate();
            }}
          >
            {/* Clip only the leading run so selection and copying retain the full ID. */}
            <span
              ref={idText}
              dir="ltr"
              className="df-finding-id-value min-w-0 select-all whitespace-nowrap underline underline-offset-2"
            >
              <span className="inline-block max-w-[10ch] truncate align-bottom underline @max-[400px]:max-w-[6ch]">
                {id.slice(0, -4)}
              </span>
              <span>{id.slice(-4)}</span>
            </span>
            {isSuccess ? (
              <Check aria-hidden className="size-2.5 shrink-0" />
            ) : (
              <Copy aria-hidden className="size-2.5 shrink-0" />
            )}
          </button>
        </Tooltip>
      </span>
      <span role="status" className={isError ? "text-danger" : "sr-only"}>
        {feedback}
      </span>
    </>
  );
}

export function CanonicalAffectedAreas({
  locations,
  observation,
  sourcePanelId,
  actionForLocation,
}: {
  locations: FindingLocation[];
  observation?: Observation;
  sourcePanelId: string;
  actionForLocation: (location: FindingLocation) => (() => void) | undefined;
}) {
  const labelId = useId();
  const areas = new Map<string, FindingLocation>();
  for (const location of locations) {
    const { path, start_line, end_line } = location;
    if (path.trim()) {
      const key = JSON.stringify([
        path,
        start_line ?? null,
        end_line ?? start_line ?? null,
      ]);
      areas.set(key, location);
    }
  }
  if (!areas.size) return null;
  return (
    <section className="df-canonical-affected-areas">
      <h2 id={labelId}>
        <FormattedMessage
          id="defenseFactory.canonical.affectedAreas"
          defaultMessage="Affected areas"
          description="Files and line ranges affected by this finding."
        />
      </h2>
      <ul aria-labelledby={labelId}>
        {Array.from(areas, ([key, location]) => (
          <li key={key}>
            <CanonicalLocation
              location={location}
              observation={observation}
              sourcePanelId={sourcePanelId}
              onViewEvidence={actionForLocation(location)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function FindingTitle({ title }: { title: Finding["title"] }) {
  return (
    <h1>
      {title || (
        <FormattedMessage
          id="defenseFactory.canonical.untitled"
          defaultMessage="Untitled finding"
          description="Fallback finding title."
        />
      )}
    </h1>
  );
}

export function FindingDesignHeading({
  finding,
  observation,
}: {
  finding: Finding;
  observation?: Observation;
}) {
  return (
    <header className="df-finding-design-heading">
      <FindingTitle title={finding.title} />
      <p>
        <span title={finding.id}>{finding.id}</span> ·{" "}
        {observation ? repositoryLabel(observation.repo_url) : finding.repo_id}
      </p>
    </header>
  );
}

export function CanonicalFindingMetadata({
  finding,
  observation,
  showResolution = true,
}: {
  finding: CanonicalFinding;
  observation?: Observation;
  showResolution?: boolean;
}) {
  return (
    <>
      <FindingObservedBy observation={observation} />
      {showResolution && <FindingResolutionFields finding={finding} />}
    </>
  );
}

type RecordFieldsProps = {
  finding: Finding;
  observation?: Observation;
  showResolution?: boolean;
};

function FindingObservedBy({ observation }: { observation?: Observation }) {
  if (!observation || observation.source.kind === "imported") return null;
  return (
    <FindingMetadataRow
      label={
        <FormattedMessage
          id="defenseFactory.finding.design.observedBy"
          defaultMessage="Observed by"
          description="The scanner that reported this finding."
        />
      }
    >
      <span className="inline-flex max-w-full items-center gap-1.5">
        <span className="df-observation-avatar shrink-0" aria-hidden="true">
          <WorkbenchDaybreakIcon size={16} />
        </span>
        <span>
          <FormattedMessage {...OBSERVATION_PROVIDER} />
        </span>
      </span>
    </FindingMetadataRow>
  );
}

export function FindingDesignMetadata({
  finding,
  observation,
  showResolution = true,
}: RecordFieldsProps) {
  return (
    <dl className="df-finding-metadata">
      <FindingMetadataRow
        label={
          <FormattedMessage
            id="defenseFactory.finding.design.repository"
            defaultMessage="Repository"
            description="Repository containing the finding."
          />
        }
      >
        <span className="font-mono">
          {observation
            ? repositoryLabel(observation.repo_url)
            : finding.repo_id}
        </span>
      </FindingMetadataRow>
      <FindingMetadataRow label={<RecordedLabel />}>
        <FindingDate value={finding.created_at} />
      </FindingMetadataRow>
      <FindingObservedBy observation={observation} />
      {showResolution && <FindingResolutionFields finding={finding} />}
    </dl>
  );
}

function RecordedLabel() {
  return (
    <FormattedMessage
      id="defenseFactory.finding.design.recorded"
      defaultMessage="Recorded"
      description="Creation date of this saved finding record, not first discovery."
    />
  );
}

function FindingDate({ value }: { value: string }) {
  const intl = useIntl();
  return (
    <time dateTime={value}>
      {intl.formatDate(value, {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })}
    </time>
  );
}

function FindingResolutionFields({ finding }: { finding: Finding }) {
  return (
    <>
      {finding.resolution_reason && (
        <FindingMetadataRow
          label={
            <FormattedMessage
              id="defenseFactory.finding.design.reason"
              defaultMessage="Resolution reason"
              description="Saved reason for the current resolution."
            />
          }
        >
          <Report>{finding.resolution_reason}</Report>
        </FindingMetadataRow>
      )}
      {finding.resolution_set_by_email && (
        <FindingMetadataRow
          label={
            <FormattedMessage
              id="defenseFactory.canonical.resolvedBy"
              defaultMessage="Resolved by"
              description="Canonical resolution attribution."
            />
          }
        >
          {finding.resolution_set_by_email}
        </FindingMetadataRow>
      )}
    </>
  );
}
