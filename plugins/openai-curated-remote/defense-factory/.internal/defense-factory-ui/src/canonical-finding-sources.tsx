import { useFindingDetailUrls } from "./use-finding-detail-urls";
import { ChevronDown } from "@oai/ds/icons/chevron-down";
import { useFindingDetailDesign } from "./app-context";
import { Fragment, useId, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { useLocation, useNavigate } from "react-router";

import { canonicalAccessLost } from "./canonical-access";
import type { ReviewedObservation } from "./canonical-finding-feedback";
import type { DefenseFactoryResponse } from "./contract";
import { DateTime, RequestRetry } from "./ui";
import { useCanonicalFindingSources } from "./use-canonical-finding-sources";
import { WorkbenchButton } from "./workbench/controls";
import { FindingSeverityBadge } from "./workbench/finding-badges";
import { locationLabel } from "./workbench/findings-utils";
import { WorkbenchDaybreakIcon } from "./workbench/icons";
import { WorkbenchState } from "./workbench/layout";
import { OBSERVATION_PROVIDER } from "./workbench/messages";
import { formatShortRunId } from "./workbench/scans-model";
import { PathListPreview } from "./workbench/scan-path-counter";
import { replaceWorkbenchState } from "./workbench/scroll-restoration";
import Table from "./workbench/table";
import "./canonical-finding-sources.css";

type Source =
  DefenseFactoryResponse<"canonical_findings_sources">["items"][number];

function latestObservations(items: Source[]): Source[] {
  const observations = new Map<string, Source>();
  for (const item of items) {
    const previous = observations.get(item.raw_finding_id);
    // Memberships track versions. Prefer metadata that passed the API's checks.
    const version = item.source.commit_scan?.finding_version ?? 0;
    const previousVersion = previous?.source.commit_scan?.finding_version ?? 0;
    if (
      !previous ||
      (item.summary && !previous.summary) ||
      (Boolean(item.summary) === Boolean(previous.summary) &&
        (version > previousVersion ||
          (version === previousVersion &&
            Date.parse(item.linked_at) > Date.parse(previous.linked_at))))
    ) {
      observations.set(item.raw_finding_id, item);
    }
  }
  return [...observations.values()];
}

function ObservationLocations({
  locations,
}: {
  locations: NonNullable<Source["summary"]>["locations"];
}) {
  const intl = useIntl();
  const paths = locations.map(
    (point) =>
      locationLabel(point) +
      (point.start_line && point.end_line && point.end_line > point.start_line
        ? `–${point.end_line}`
        : ""),
  );
  return (
    <p className="df-observation-locations">
      {paths[0] ?? "—"}
      {paths.length > 1 && (
        <>
          {" "}
          <PathListPreview
            paths={paths}
            label={intl.formatMessage(
              {
                id: "defenseFactory.observations.locationCount",
                defaultMessage:
                  "{count, plural, one {# location} other {# locations}}",
                description:
                  "Show all recorded file paths and line ranges for this observation.",
              },
              { count: paths.length },
            )}
            className="df-observation-location-count"
          >
            +{intl.formatNumber(paths.length - 1)}
          </PathListPreview>
        </>
      )}
    </p>
  );
}

const sourceNames = defineMessages({
  repository_scan: {
    id: "defenseFactory.observations.repositoryScan",
    defaultMessage: "Repository scan",
    description: "Original observation source.",
  },
  commit_scan: {
    id: "defenseFactory.observations.commitScan",
    defaultMessage: "Commit scan",
    description: "Original observation source.",
  },
  pr_review: {
    id: "defenseFactory.observations.pullRequest",
    defaultMessage: "Pull request review",
    description: "Original observation source.",
  },
});

function ObservationRow({
  item,
  onSelectFeedback,
}: {
  item: Source;
  onSelectFeedback: (observation: ReviewedObservation) => void;
}) {
  const { rawFindingUrl } = useFindingDetailUrls();
  const intl = useIntl();
  const design = useFindingDetailDesign();
  const location = useLocation();
  const detailsId = useId();
  const kindId = useId();
  const [expanded, setExpanded] = useState(false);
  const kind = intl.formatMessage(sourceNames[item.source.kind]);
  const scanId =
    item.source.repository_scan?.workflow_run_id ?? item.source.commit_scan?.scan_id;
  const summary = item.summary;
  const firstLocation = summary?.locations[0];
  const additionalLocations = Math.max(0, (summary?.locations.length ?? 0) - 1);
  const position = firstLocation ? locationLabel(firstLocation) : "—";
  const observedDate = summary?.observed_at ? (
    <time dateTime={summary.observed_at}>
      {intl.formatDate(summary.observed_at, {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })}
    </time>
  ) : (
    <span className="text-secondary">—</span>
  );
  return (
    <Fragment>
      <Table.Row>
        <Table.Cell>
          <Table.RowLink
            to={{
              pathname: rawFindingUrl(item.raw_finding_id),
              search: location.search,
              hash: location.hash,
            }}
            state={location.state}
            aria-describedby={scanId ? kindId : undefined}
            className="flex items-center gap-1.5"
          >
            <span className="df-observation-avatar" aria-hidden="true">
              <WorkbenchDaybreakIcon size={16} />
            </span>
            <span className="flex flex-col gap-0.5">
              <span>{intl.formatMessage(OBSERVATION_PROVIDER)}</span>
              <span className="text-xs text-secondary" title={scanId ?? undefined}>
                {scanId ? (
                  <FormattedMessage
                    id="defenseFactory.observations.scanId"
                    defaultMessage="Scan {id}"
                    description="Short identifier of the scan that reported this observation."
                    values={{ id: formatShortRunId(scanId) }}
                  />
                ) : (
                  kind
                )}
              </span>
            </span>
          </Table.RowLink>
          {design && <p className="text-xs text-secondary">{observedDate}</p>}
        </Table.Cell>
        <Table.Cell>
          <span id={kindId} hidden={!design}>
            {kind}
          </span>
          {!design && observedDate}
        </Table.Cell>
        <Table.Cell>
          <FindingSeverityBadge
            severity={summary?.reported_severity}
            density="compact"
          />
        </Table.Cell>
        <Table.Cell divClassName="min-h-[40px] items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5 text-xs">
            {design ? (
              <ObservationLocations locations={summary?.locations ?? []} />
            ) : (
              <p className="truncate" title={position}>
                {position}
              </p>
            )}
            <p
              className="text-secondary"
              title={summary?.observed_revision ?? undefined}
            >
              {summary?.observed_revision?.slice(0, 7) ?? "—"}
              {!design && additionalLocations > 0 && (
                <FormattedMessage
                  id="defenseFactory.observations.moreLocations"
                  defaultMessage=" · {count} more locations"
                  description="Additional source locations shown in expanded details."
                  values={{ count: additionalLocations }}
                />
              )}
            </p>
          </div>
          {!design && (
            <WorkbenchButton
              type="button"
              color="ghost"
              size="iconCircleSm"
              aria-expanded={expanded}
              aria-controls={detailsId}
              aria-label={intl.formatMessage(
                {
                  id: "defenseFactory.observations.details",
                  defaultMessage: "{kind} source details",
                  description: "Expand original observation metadata.",
                },
                { kind },
              )}
              onClick={() => setExpanded(!expanded)}
            >
              <ChevronDown
                aria-hidden="true"
                className={expanded ? "rotate-180" : ""}
              />
            </WorkbenchButton>
          )}
        </Table.Cell>
      </Table.Row>
      {!design && expanded && (
        <Table.Row>
          <Table.Cell
            colSpan={4}
            divClassName="block"
            className="df-observation-details"
          >
            <div id={detailsId} className="space-y-3 text-xs">
              <p className="text-secondary">
                <FormattedMessage
                  id="defenseFactory.canonical.linkedAt"
                  defaultMessage="Linked {date}"
                  description="Current membership link timestamp, not inferred deduplication rationale."
                  values={{ date: <DateTime value={item.linked_at} /> }}
                />
              </p>
              {!summary && (
                <p className="text-secondary">
                  <FormattedMessage
                    id="defenseFactory.observations.unavailable"
                    defaultMessage="Original observation metadata is unavailable."
                    description="Source metadata is absent without replacing it with canonical values."
                  />
                </p>
              )}
              {summary && summary.locations.length > 0 && (
                <ul className="space-y-1">
                  {summary.locations.map((point, index) => (
                    <li key={index} className="break-all">
                      {point.path}
                      {point.start_line ? `:${point.start_line}` : ""}
                    </li>
                  ))}
                </ul>
              )}
              {item.source.kind === "commit_scan" && (
                <p className="text-secondary">
                  <FormattedMessage
                    id="defenseFactory.canonical.mutableCommit"
                    defaultMessage="The original link opens the available commit report. An overwritten report version cannot be recovered from this reference."
                    description="A saved source reference is not a snapshot of a mutable commit report."
                  />
                </p>
              )}
              <details>
                <summary className="cursor-pointer">
                  <FormattedMessage
                    id="defenseFactory.canonical.membershipProvenance"
                    defaultMessage="Recorded source reference"
                    description="Saved source version and provenance for this membership."
                  />
                </summary>
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-all">
                  {JSON.stringify(item.source, null, 2)}
                </pre>
              </details>
              <WorkbenchButton
                type="button"
                size="compact"
                color="outlineSurface"
                onClick={() =>
                  onSelectFeedback({
                    id: item.raw_finding_id,
                    label: item.source.kind.replaceAll("_", " "),
                  })
                }
              >
                <FormattedMessage
                  id="defenseFactory.canonical.feedback.selectEvidence"
                  defaultMessage="Include this evidence in feedback"
                  description="Select an original observation as optional canonical feedback context."
                />
              </WorkbenchButton>
            </div>
          </Table.Cell>
        </Table.Row>
      )}
    </Fragment>
  );
}

function FindingObservationTable({
  items,
  rowsId,
  onSelectFeedback,
}: {
  items: ReadonlyArray<Source>;
  rowsId: string;
  onSelectFeedback: (observation: ReviewedObservation) => void;
}) {
  const design = useFindingDetailDesign();
  return (
    <div
      className={`overflow-x-auto rounded-lg border border-default${
        design ? " df-observation-preview" : ""
      }`}
    >
      <Table.Root className="df-observations" fixed>
        <Table.Header>
          <Table.HeaderCell className="w-[196px]">
            <FormattedMessage
              id="defenseFactory.observations.provider"
              defaultMessage="Observed by"
              description="Observation provider column."
            />
          </Table.HeaderCell>
          <Table.HeaderCell className="w-[140px]">
            {design ? (
              <FormattedMessage
                id="defenseFactory.observations.scanType"
                defaultMessage="Scan type"
                description="Type of scan or review that produced this observation."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.observations.date"
                defaultMessage="Observed"
                description="Original observation date, not membership link time."
              />
            )}
          </Table.HeaderCell>
          <Table.HeaderCell className="w-[148px]">
            <FormattedMessage
              id="defenseFactory.observations.severity"
              defaultMessage="Reported severity"
              description="Original severity before triage."
            />
          </Table.HeaderCell>
          <Table.HeaderCell>
            <FormattedMessage
              id="defenseFactory.observations.location"
              defaultMessage="Location"
              description="Original source location and revision."
            />
          </Table.HeaderCell>
        </Table.Header>
        <Table.Body id={rowsId}>
          {items.map((item) => (
            <ObservationRow
              key={item.raw_finding_id}
              item={item}
              onSelectFeedback={onSelectFeedback}
            />
          ))}
        </Table.Body>
      </Table.Root>
    </div>
  );
}

const observationPreviewLimit = 3;

export function CanonicalFindingSources({
  id,
  onSelectFeedback,
}: {
  id: string;
  onSelectFeedback: (observation: ReviewedObservation) => void;
}) {
  const sources = useCanonicalFindingSources(id, true);
  const design = useFindingDetailDesign();
  const location = useLocation();
  const navigate = useNavigate();
  const expanded = design && location.state?.expandedFindingObservations === id;
  const titleId = useId();
  const rowsId = useId();
  const accessLost = canonicalAccessLost(sources.error);
  const waiting =
    (!sources.data && sources.isPending) ||
    (sources.isFetching && !sources.isFetchedAfterMount);
  const items =
    accessLost || waiting
      ? []
      : latestObservations(
          sources.data?.pages.flatMap((page) => page.items) ?? [],
        );
  const hiddenCount = Math.max(0, items.length - observationPreviewLimit);
  const visibleItems =
    design && !expanded ? items.slice(0, observationPreviewLimit) : items;
  const hasNextPage = !waiting && !accessLost && sources.hasNextPage;
  const showToggle = design && (hiddenCount > 0 || hasNextPage);
  const showPager = hasNextPage && (!design || (expanded && !sources.error));
  return (
    <section
      className={design ? "df-finding-observations" : "min-w-0 space-y-2"}
      aria-labelledby={titleId}
    >
      <h2
        id={titleId}
        className={
          design ? undefined : "text-xs font-normal uppercase text-secondary"
        }
      >
        <FormattedMessage
          id="defenseFactory.observations.title"
          defaultMessage="Observations"
          description="Original findings linked to this canonical finding."
        />
      </h2>
      {waiting && (
        <p className="text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.canonical.sourcesLoading"
            defaultMessage="Loading originals…"
            description="Source membership loading state."
          />
        </p>
      )}
      {sources.error && (
        <WorkbenchState
          variant="panel"
          action={
            <RequestRetry
              retrying={sources.isFetching}
              retry={() =>
                sources.isFetchNextPageError
                  ? sources.fetchNextPage()
                  : sources.refetch()
              }
            />
          }
        >
          <FormattedMessage
            id="defenseFactory.canonical.sourcesError"
            defaultMessage="Original findings could not be loaded."
            description="Source listing failure."
          />
        </WorkbenchState>
      )}
      {visibleItems.length > 0 && (
        <FindingObservationTable
          items={visibleItems}
          rowsId={rowsId}
          onSelectFeedback={onSelectFeedback}
        />
      )}
      {!waiting && !sources.error && items.length === 0 && (
        <p className="text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.canonical.sourcesEmpty"
            defaultMessage="No Daybreak observations are visible on this page."
            description="This page has no visible native scan or review observations. Later pages may have more."
          />
        </p>
      )}
      {showToggle && (
        <WorkbenchButton
          color="ghostSecondary"
          size="compact"
          type="button"
          aria-controls={items.length ? rowsId : undefined}
          aria-expanded={expanded}
          disabled={!expanded && hiddenCount === 0 && sources.isFetching}
          onClick={() => {
            // Reveal loaded observations before fetching the next source page.
            if (!expanded && hiddenCount === 0 && hasNextPage) {
              void sources.fetchNextPage();
            }
            replaceWorkbenchState(location, navigate, {
              expandedFindingObservations: expanded ? undefined : id,
              returnToReportLink: undefined,
            });
          }}
        >
          {expanded ? (
            <FormattedMessage
              id="defenseFactory.observations.showFewer"
              defaultMessage="Show fewer observations"
              description="Return to the observation preview."
            />
          ) : hasNextPage ? (
            <FormattedMessage
              id="defenseFactory.observations.showMore"
              defaultMessage="Show more observations"
              description="Reveal additional original observations when more source pages are available."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.observations.showRemaining"
              defaultMessage="{count, plural, one {Show # more observation} other {Show # more observations}}"
              description="Reveal the remaining loaded observations when the exact count is known."
              values={{ count: hiddenCount }}
            />
          )}
        </WorkbenchButton>
      )}
      {showPager && (
        <WorkbenchButton
          color={design ? "ghostSecondary" : "outlineSurface"}
          size={design ? "compact" : undefined}
          type="button"
          disabled={sources.isFetching}
          loading={sources.isFetchingNextPage}
          onClick={() => void sources.fetchNextPage()}
        >
          {design ? (
            <FormattedMessage
              id="defenseFactory.observations.loadMore"
              defaultMessage="Load more observations"
              description="Fetch the next page of observations."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.canonical.sourcesMore"
              defaultMessage="Load more originals"
              description="Traverse the next source membership page."
            />
          )}
        </WorkbenchButton>
      )}
    </section>
  );
}
