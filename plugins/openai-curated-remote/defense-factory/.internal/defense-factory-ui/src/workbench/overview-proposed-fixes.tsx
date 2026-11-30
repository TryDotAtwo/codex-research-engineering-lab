import { useQueries, useQuery } from "@tanstack/react-query";
import { Code } from "@oai/ds/icons/code";
import {
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud, WelcomeContext } from "../app-context";
import { securityClient } from "../client";
import { AppLink } from "../link";
import { fixDetailUrl } from "../fix-detail";
import {
  scanListData,
  visibleScanRunQuery,
} from "../scan-list-queries";
import { WorkbenchButton, WorkbenchLink } from "./controls";
import { WorkbenchIcon } from "./icons";
import {
  hasFindingFixContext,
  type CanonicalFinding,
} from "./canonical-findings-query";
import { OPEN_FINDING_STATUSES } from "./findings-utils";
import { WorkbenchSkeleton } from "./layout";
import {
  OverviewEmptyCard,
  OverviewUnavailable,
  type OverviewRecovery,
} from "./overview-components";
import {
  getProposedFixes,
  type ProposedFix,
  type useProposedFixesQuery,
} from "./proposed-fixes-query";
import {
  FixStatusBadge,
  findingRemediationQuery,
  fixReviewStatus,
  fixSummaryHeadline,
  proposedFixStatuses,
} from "./suggested-fix";

type FixesQuery = ReturnType<typeof useProposedFixesQuery>;

function ProposedFixCard({ fix }: { fix: ProposedFix }) {
  const intl = useIntl();
  const repository = fix.repo_full_name?.trim() || fix.repo_id?.trim();
  const headline =
    fix.finding_title ||
    fixSummaryHeadline(fix.summary) ||
    intl.formatMessage({
      id: "codexSecurity.workbench.findings.table.untitled",
      defaultMessage: "Untitled finding",
      description:
        "Fallback title for a finding whose canonical snapshot has no title.",
    });
  return (
    <li className="df-proposed-fix-card">
      <h3
        className="truncate text-[14px] leading-5 font-normal text-start"
        title={headline}
      >
        {headline}
      </h3>
      <p className="mt-1 flex items-baseline gap-1 text-[13px] leading-4 wrap-anywhere text-token-text-secondary md:mt-1.5 md:block md:text-[12px] md:leading-3.5">
        <span>
          <FormattedMessage
            id="defenseFactory.overview.proposedFixes.impact"
            defaultMessage="Fixes 1 finding"
            description="Each proposed fix addresses one finding. This caption appears below its headline."
          />
        </span>
        {repository && (
          <>
            <span aria-hidden="true" className="md:hidden">
              ·
            </span>
            <span
              className="flex-1 max-md:truncate md:mt-1 md:block md:font-mono"
              title={repository}
            >
              {repository}
            </span>
          </>
        )}
      </p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 md:flex-nowrap md:pt-2">
        <FixStatusBadge status={fixReviewStatus(fix)} density="compact" />
        <WorkbenchLink
          color="outlineSurface"
          size="compact"
          className="rounded-full!"
          to={fixDetailUrl(fix.canonical_finding_id)}
          aria-label={intl.formatMessage(
            {
              id: "defenseFactory.overview.proposedFixes.review",
              defaultMessage: "Review {title}",
              description:
                "Accessible link label to open a proposed fix. Title is the card headline.",
            },
            { title: headline },
          )}
        >
          <FormattedMessage
            id="codex.security.fixes.review"
            defaultMessage="Review"
            description="Open the fix details page for review."
          />
        </WorkbenchLink>
      </div>
    </li>
  );
}

function ProposedFixesHeader({
  headingId,
  children,
  compact = false,
}: {
  headingId: string;
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <header
      className={`flex items-center gap-1 ${compact ? "min-h-6" : "min-h-8"}`}
    >
      <h2 id={headingId} className="me-auto text-[16px] font-medium">
        <FormattedMessage
          id="defenseFactory.overview.proposedFixes.title"
          defaultMessage="Proposed fixes"
          description="Heading above security fixes that are ready to review on the overview."
        />
      </h2>
      {children}
    </header>
  );
}

function EmptyProposedFixes({
  headingId,
  findings,
  repo,
}: {
  headingId: string;
  findings: readonly CanonicalFinding[];
  repo?: string;
}) {
  const intl = useIntl();
  const cloud = useCloud();
  const welcome = useContext(WelcomeContext);
  // Overview already loads up to five open findings for the current repository scope.
  const candidates = findings.filter(
    (finding) =>
      OPEN_FINDING_STATUSES.includes(finding.status ?? "new") &&
      hasFindingFixContext(finding),
  );
  const availability = useQueries({
    queries: candidates.map(({ id }) => findingRemediationQuery(cloud, id)),
  });
  const actionable = availability.some(
    (result, index) =>
      result.isSuccess &&
      result.isFetchedAfterMount &&
      result.data.canonical_finding_id === candidates[index]?.id &&
      result.data.enabled &&
      !result.data.latest_patch,
  );
  const hasScanHistory = welcome?.kind === "workspace" && welcome.hasScans;
  const knownEmptyHistory = welcome?.kind === "setup";
  const history = useQuery({
    ...visibleScanRunQuery(securityClient, cloud),
    enabled:
      !actionable &&
      !knownEmptyHistory &&
      !hasScanHistory &&
      !availability.some((result) => result.isFetching),
  });
  const beforeFirstScan =
    knownEmptyHistory ||
    (!hasScanHistory && history.isSuccess && !history.data);
  const search = new URLSearchParams(repo ? { repo_id: repo } : {}).toString();
  const fixesSearch = new URLSearchParams(search);
  fixesSearch.set("fix_status", proposedFixStatuses.join(","));
  return (
    <>
      <ProposedFixesHeader headingId={headingId} compact={!actionable}>
        {actionable && (
          <AppLink
            to={{ pathname: "/fixes", search: fixesSearch.toString() }}
            className="inline-flex size-8 items-center justify-center rounded-lg text-token-text-primary focus-visible:outline-2"
            aria-label={intl.formatMessage({
              id: "defenseFactory.overview.proposedFixes.view",
              defaultMessage: "View proposed fixes",
              description:
                "Open the Fixes page for the current repository selection.",
            })}
          >
            <WorkbenchIcon name="forward" />
          </AppLink>
        )}
      </ProposedFixesHeader>
      <OverviewEmptyCard
        icon={<Code className="size-5" />}
        title={
          <FormattedMessage
            id="defenseFactory.overview.proposedFixes.empty"
            defaultMessage="No fixes available to review"
            description="Heading when the selected repositories have no proposed fixes to review."
          />
        }
        action={
          actionable && (
            <WorkbenchLink
              color="outlineSurface"
              className="rounded-full! px-4! sm:min-h-9!"
              to={{ pathname: "/findings", search }}
            >
              <FormattedMessage
                id="defenseFactory.overview.proposedFixes.viewFindings"
                defaultMessage="View findings"
                description="Open Findings in the current repository selection to generate a fix."
              />
            </WorkbenchLink>
          )
        }
      >
        {actionable ? (
          <FormattedMessage
            id="defenseFactory.overview.proposedFixes.generate"
            defaultMessage="Open a finding and select <strong>Generate fix</strong> to get started."
            description="Next step when a finding in the current selection supports generating a fix."
            values={{
              strong: (text) => <strong className="font-medium">{text}</strong>,
            }}
          />
        ) : beforeFirstScan ? (
          <FormattedMessage
            id="defenseFactory.overview.proposedFixes.scan"
            defaultMessage="Run a scan to find issues you can generate fixes for."
            description="Next step before the first scan, using the existing scan action on Overview."
          />
        ) : null}
      </OverviewEmptyCard>
    </>
  );
}

export function OverviewProposedFixes({
  query,
  findings = [],
  repo,
  resolvingScope,
  scopeRecovery,
}: {
  query: FixesQuery;
  findings?: readonly CanonicalFinding[];
  repo?: string;
  resolvingScope?: boolean;
  scopeRecovery?: OverviewRecovery;
}) {
  const intl = useIntl();
  const headingId = useId();
  const listId = useId();
  const row = useRef<HTMLUListElement>(null);
  const [arrows, setArrows] = useState({ previous: false, next: false });
  // patches_list is ordered by parent severity, then newest finding, across cursors.
  const pages = scanListData(query)?.pages;
  const fixes = getProposedFixes(pages);
  const total =
    pages?.[0]?.total ?? (query.hasNextPage ? undefined : fixes.length);
  const recovery =
    scopeRecovery ??
    (query.isError
      ? {
          retry: query.isFetchNextPageError
            ? query.fetchNextPage
            : query.refetch,
          retrying: query.isFetching,
        }
      : undefined);
  const unavailable = recovery !== undefined;
  const loading =
    !unavailable &&
    (resolvingScope || query.isPending || (!fixes.length && query.hasNextPage));
  const canFetchMore =
    !recovery && !resolvingScope && query.hasNextPage && !query.isFetching;
  const { fetchNextPage } = query;
  useLayoutEffect(() => {
    const list = row.current;
    if (!list) return;
    const measure = () => {
      const start = Math.abs(list.scrollLeft);
      const remaining = list.scrollWidth - list.clientWidth - start;
      const previous = start > 1;
      const next = remaining > 1;
      setArrows((current) =>
        current.previous === previous && current.next === next
          ? current
          : { previous, next },
      );
      // Read through sparse pages, then fetch ahead as the last card comes into view.
      if (
        canFetchMore &&
        (!fixes.length ||
          remaining <= (list.firstElementChild?.clientWidth ?? 0))
      ) {
        void fetchNextPage({ cancelRefetch: false });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", measure);
    };
  }, [fixes.length, canFetchMore, fetchNextPage, loading, unavailable]);

  function scrollCard(forward: boolean) {
    const list = row.current;
    const card = list?.firstElementChild;
    if (!list || !card) return;
    const style = getComputedStyle(list);
    const step =
      card.getBoundingClientRect().width + parseFloat(style.columnGap);
    list.scrollBy({
      left: forward !== (style.direction === "rtl") ? step : -step,
    });
  }

  if (!loading && !recovery && !fixes.length) {
    if (!query.isSuccess || !pages?.length) return null;
    return (
      <section
        className="flex min-w-0 flex-col gap-3"
        aria-labelledby={headingId}
      >
        <EmptyProposedFixes
          key={query.dataUpdatedAt}
          headingId={headingId}
          findings={findings}
          repo={repo}
        />
      </section>
    );
  }
  return (
    <section
      className="flex min-w-0 flex-col gap-3"
      aria-labelledby={headingId}
    >
      <ProposedFixesHeader headingId={headingId}>
        {!loading && !recovery && total != null ? (
          <span className="text-[14px] text-token-text-secondary md:hidden">
            {intl.formatNumber(total)}
          </span>
        ) : null}
        {!loading && !recovery && arrows.previous ? (
          <WorkbenchButton
            type="button"
            color="ghost"
            size="iconCircleSm"
            aria-controls={listId}
            aria-label={intl.formatMessage({
              id: "defenseFactory.overview.proposedFixes.previous",
              defaultMessage: "Previous proposed fix",
              description: "Scroll the row back by one proposed fix.",
            })}
            onClick={() => scrollCard(false)}
          >
            <WorkbenchIcon name="previousCard" />
          </WorkbenchButton>
        ) : null}
        {!loading && !recovery && arrows.next ? (
          <WorkbenchButton
            type="button"
            color="ghost"
            size="iconCircleSm"
            aria-controls={listId}
            aria-label={intl.formatMessage({
              id: "defenseFactory.overview.proposedFixes.next",
              defaultMessage: "Next proposed fix",
              description: "Scroll the row forward by one proposed fix.",
            })}
            onClick={() => scrollCard(true)}
          >
            <WorkbenchIcon name="nextCard" />
          </WorkbenchButton>
        ) : null}
      </ProposedFixesHeader>
      {recovery ? (
        <OverviewUnavailable showLabel recovery={recovery} />
      ) : (
        <ul
          ref={row}
          id={listId}
          aria-labelledby={headingId}
          aria-busy={Boolean(loading)}
          className="df-proposed-fixes-row"
        >
          {loading
            ? [0, 1, 2].map((index) => (
                <li
                  key={index}
                  aria-hidden="true"
                  className="df-proposed-fix-card"
                >
                  <WorkbenchSkeleton className="h-4 w-4/5" />
                  <WorkbenchSkeleton className="mt-2 h-3 w-1/4" />
                  <WorkbenchSkeleton className="mt-1 h-3 w-2/5" />
                </li>
              ))
            : fixes.map((fix) => (
                <ProposedFixCard key={fix.canonical_finding_id} fix={fix} />
              ))}
        </ul>
      )}
    </section>
  );
}
