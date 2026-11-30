import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { FormattedMessage } from "react-intl";
import { useSearchParams } from "react-router";

import { useCloud } from "./app-context";
import { PrivateFindingAssessment } from "./private-finding-assessment";
import {
  PrivateRepositorySelection,
  usePrivateRepositorySelection,
} from "./private-repository-selection";
import { DefenseFactoryRequestError, securityClient } from "./client";
import {
  ImportedObservationError,
  ImportedObservationHistory,
} from "./imported-observation-history";
import {
  canOpenReportImports,
  type PrivateImportIdentity,
} from "./private-import-scope";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";
import { WorkbenchState } from "./workbench/layout";
import { PrivateImportedFindingDetail } from "./workbench/private-imported-finding-detail";

const observationIdPattern = /^aio_[0-9a-f]{64}$/;

const privateReadOptions = {
  retry: false,
  staleTime: 0,
  gcTime: 0,
  refetchOnMount: "always",
  refetchOnWindowFocus: true,
} as const;

function isPrivateAccessError(error: Error | null) {
  return (
    error instanceof DefenseFactoryRequestError &&
    (error.status === 401 ||
      error.status === 403 ||
      error.status === 404 ||
      error.category === "unauthenticated" ||
      error.category === "permission_denied" ||
      error.category === "not_found")
  );
}

function InboxLoading() {
  return (
    <WorkbenchState loading>
      <FormattedMessage
        id="defenseFactory.inbox.loading"
        defaultMessage="Loading your imported findings…"
        description="Private inbox evidence loading state."
      />
    </WorkbenchState>
  );
}

function SavedAssessmentSearch({
  id,
  observationId,
  version,
}: {
  id: string;
  observationId: string;
  version: number;
}) {
  const lookup = useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: async (page: string | undefined) => {
      const result = await securityClient.request({
        operation: "imported_observations_get",
        parameters: {
          path: { imported_finding_id: id, observation_id: observationId },
          query: {
            include_saved_assessment: true,
            ...(page ? { assessment_page: page } : {}),
          },
        },
      });
      if (
        result.id !== observationId ||
        result.version !== version ||
        result.imported_finding_id !== id ||
        !result.saved_assessment_search
      ) {
        throw new Error("Saved assessment search unavailable");
      }
      const savedId = result.saved_assessment_id;
      if (savedId != null && !/^wfr_[0-9a-f]{64}$/.test(savedId)) {
        throw new Error("Invalid saved assessment ID");
      }
      return { savedId, next: result.saved_assessment_search.next };
    },
  });
  const { savedId, next } = lookup.data ?? {};
  const page = lookup.isError || lookup.isPending ? lookup.variables : next;
  if (savedId) {
    return (
      <WorkbenchLink
        color="outlineSurface"
        to={{
          search: `?${new URLSearchParams({ observation: observationId, assessment: savedId })}`,
        }}
      >
        <FormattedMessage
          id="defenseFactory.inbox.openSavedAssessment"
          defaultMessage="Open saved assessment"
          description="Open the verified private assessment for this observation."
        />
      </WorkbenchLink>
    );
  }
  if (lookup.isSuccess && !next) {
    return (
      <span role="status">
        <FormattedMessage
          id="defenseFactory.inbox.noSavedAssessment"
          defaultMessage="No saved assessment found for this observation."
          description="The creator's search finished without an eligible result."
        />
      </span>
    );
  }
  return (
    <>
      {lookup.isError && (
        <span role="status">
          <FormattedMessage
            id="defenseFactory.inbox.savedAssessmentSearchUnavailable"
            defaultMessage="Saved assessment search is unavailable."
            description="The private result could not be checked."
          />
        </span>
      )}
      <WorkbenchButton
        color="outlineSurface"
        disabled={lookup.isPending}
        onClick={() => lookup.mutate(page ?? undefined)}
      >
        {page ? (
          <FormattedMessage
            id="defenseFactory.inbox.searchOlderAssessments"
            defaultMessage="Search older assessments"
            description="Continue checking earlier attempts on this observation."
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.inbox.findSavedAssessment"
            defaultMessage="Find saved assessment"
            description="Check for a saved private assessment without starting a new assessment."
          />
        )}
      </WorkbenchButton>
      {lookup.isError && page && (
        <WorkbenchButton color="ghost" onClick={() => lookup.mutate(undefined)}>
          <FormattedMessage
            id="defenseFactory.inbox.restartAssessmentSearch"
            defaultMessage="Start search again"
            description="Start again at the newest page if the continuation is no longer usable."
          />
        </WorkbenchButton>
      )}
    </>
  );
}

export function ImportedFindingDetail({
  scope,
  id,
  hasFindingsTabs = false,
}: {
  hasFindingsTabs?: boolean;
  scope: PrivateImportIdentity;
  id: string;
}) {
  const cloud = useCloud();
  const [search] = useSearchParams();
  const selectedId = search.get("observation");
  const invalidSelection =
    selectedId !== null && !observationIdPattern.test(selectedId);
  const [pages, setPages] = useState<Array<string | undefined>>([undefined]);
  const assessmentOptions = useRef<HTMLHeadingElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const [loadingHeight, setLoadingHeight] = useState<number>();
  const [refreshVersion, setRefreshVersion] = useState(0);
  const page = pages.at(-1);
  const query = useQuery({
    ...privateReadOptions,
    queryKey: [
      "private-imported-finding",
      scope,
      id,
      selectedId,
      refreshVersion,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "imported_findings_get",
        parameters: { path: { imported_finding_id: id } },
      }),
  });
  const report = query.data;
  const validReport =
    report?.id === id &&
    report.association.imported_finding_id === id &&
    report.observation.imported_finding_id === id &&
    observationIdPattern.test(report.observation.id);
  const enabled = validReport && !query.error && !invalidSelection;
  const historyQuery = useQuery({
    ...privateReadOptions,
    queryKey: [
      "private-imported-observations",
      scope,
      id,
      page,
      selectedId,
      refreshVersion,
    ],
    enabled,
    queryFn: () =>
      securityClient.request({
        operation: "imported_observations_list",
        parameters: {
          path: { imported_finding_id: id },
          query: { limit: 20, page },
        },
      }),
  });
  const observationQuery = useQuery({
    ...privateReadOptions,
    queryKey: [
      "private-imported-observation",
      scope,
      id,
      selectedId,
      refreshVersion,
    ],
    enabled: enabled && selectedId !== null,
    queryFn: () =>
      securityClient.request({
        operation: "imported_observations_get",
        parameters: {
          path: { imported_finding_id: id, observation_id: selectedId! },
        },
      }),
  });
  const busy =
    query.isFetching ||
    historyQuery.isFetching ||
    (selectedId !== null && observationQuery.isFetching);
  const observation =
    selectedId === null ? report?.observation : observationQuery.data;
  const mismatchedEvidence =
    (report !== undefined && !validReport) ||
    historyQuery.data?.data.some(
      (item) =>
        item.imported_finding_id !== id || !observationIdPattern.test(item.id),
    ) ||
    (selectedId !== null &&
      observation !== undefined &&
      (observation.id !== selectedId ||
        observation.imported_finding_id !== id));
  const observationError =
    historyQuery.error ?? (selectedId !== null ? observationQuery.error : null);
  // All private reads must be current before displaying either the history or
  // its selected evidence. A successful latest read cannot authorize an old version.
  const ready =
    !busy &&
    !query.error &&
    !observationError &&
    !invalidSelection &&
    !mismatchedEvidence &&
    query.isFetchedAfterMount &&
    historyQuery.isFetchedAfterMount &&
    (selectedId === null || observationQuery.isFetchedAfterMount) &&
    validReport &&
    historyQuery.data !== undefined &&
    observation !== undefined;
  useEffect(() => {
    if (ready) setLoadingHeight(undefined);
  }, [ready]);
  const refresh = () => {
    // Reserve the current reading area while the owner checks run again.
    setLoadingHeight(detailRef.current?.getBoundingClientRect().height);
    setPages([undefined]);
    setRefreshVersion((version) => version + 1);
  };
  const selection = usePrivateRepositorySelection(scope, id, refresh);
  const latestSearch = new URLSearchParams(search);
  latestSearch.delete("observation");
  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <WorkbenchLink
        to="/imports/activity"
        color="ghostSecondary"
        state={{ importOrigin: "findings" }}
      >
        <FormattedMessage
          id="defenseFactory.importDetail.recent"
          defaultMessage="My recent imports"
          description="Return from private evidence to the signed-in user's recent import runs."
        />
      </WorkbenchLink>
      {!hasFindingsTabs && (
        <WorkbenchLink to="/imports" color="ghostSecondary">
          <FormattedMessage
            id="defenseFactory.inbox.back"
            defaultMessage="Imported findings"
            description="Return to the private imported findings inbox."
          />
        </WorkbenchLink>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {selectedId !== null && (
          <WorkbenchLink
            color="ghostSecondary"
            to={{
              search: latestSearch.size ? `?${latestSearch.toString()}` : "",
            }}
          >
            <FormattedMessage
              id="defenseFactory.observationHistory.latest"
              defaultMessage="Latest evidence"
              description="Leave the selected saved version and show current private evidence."
            />
          </WorkbenchLink>
        )}
        {ready &&
          selectedId !== null &&
          canOpenReportImports(cloud) &&
          !search.has("assessment") && (
            <SavedAssessmentSearch
              key={JSON.stringify([scope, id, selectedId, refreshVersion])}
              id={id}
              observationId={selectedId}
              version={observation.version}
            />
          )}
        <WorkbenchButton color="ghost" disabled={busy} onClick={refresh}>
          <FormattedMessage
            id="defenseFactory.inbox.refresh"
            defaultMessage="Refresh"
            description="Reload private imported findings."
          />
        </WorkbenchButton>
        {ready &&
          cloud.privateFindingAssessmentsEnabled === true &&
          !search.has("assessment") && (
            <WorkbenchButton
              onClick={() => {
                assessmentOptions.current?.focus({ preventScroll: true });
                assessmentOptions.current?.scrollIntoView({ block: "start" });
              }}
            >
              <FormattedMessage
                id="defenseFactory.inbox.assessmentOptions"
                defaultMessage="Set up assessment"
                description="Go to the repository and environment controls for a private assessment."
              />
            </WorkbenchButton>
          )}
      </div>
    </div>
  );
  return (
    <section
      ref={detailRef}
      className="df-finding-detail df-finding-detail-modern df-finding-detail-design df-private-finding"
      style={
        !ready && !query.error && !observationError
          ? { minHeight: loadingHeight }
          : undefined
      }
    >
      {!busy &&
      (invalidSelection ||
        mismatchedEvidence ||
        query.error ||
        observationError) ? (
        <>
          {toolbar}
          <ImportedObservationError
            unavailable={
              invalidSelection ||
              Boolean(mismatchedEvidence) ||
              isPrivateAccessError(query.error) ||
              isPrivateAccessError(historyQuery.error) ||
              isPrivateAccessError(
                selectedId !== null ? observationQuery.error : null,
              )
            }
            retry={refresh}
          />
        </>
      ) : !ready || !report || !observation || !historyQuery.data ? (
        <>
          {toolbar}
          <InboxLoading />
        </>
      ) : (
        <PrivateImportedFindingDetail
          report={report}
          observation={observation}
          observationCount={
            pages.length === 1 && !historyQuery.data.has_more
              ? historyQuery.data.data.length
              : undefined
          }
          assessment={
            search.get("assessment") &&
            cloud.privateImportedFindingsEnabled === true && (
              <PrivateFindingAssessment
                scope={scope}
                report={report}
                observation={observation}
                reload={selection.reload}
              />
            )
          }
          history={
            <ImportedObservationHistory
              history={historyQuery.data}
              observation={observation}
              latest={report.observation}
              provider={report.source.provider}
              canGoPrevious={pages.length > 1}
              onPrevious={() => setPages((previous) => previous.slice(0, -1))}
              onNext={() => {
                const next = historyQuery.data?.next;
                if (next) setPages((previous) => [...previous, next]);
              }}
            />
          }
        >
          {toolbar}
          {!search.get("assessment") &&
            (cloud.privateFindingTargetEditsEnabled === true ||
              cloud.privateFindingAssessmentsEnabled === true) && (
              <section
                className="min-w-0"
                aria-labelledby="private-repository-and-environment"
              >
                <h2
                  ref={assessmentOptions}
                  tabIndex={-1}
                  id="private-repository-and-environment"
                  className="mb-2 text-xs font-normal uppercase text-secondary"
                >
                  <FormattedMessage
                    id="defenseFactory.inbox.repositoryAndEnvironment"
                    defaultMessage="Repository and environment"
                    description="Heading for authorized private finding repository setup and assessment controls."
                  />
                </h2>
                <PrivateRepositorySelection
                  report={report}
                  observation={observation}
                  selection={selection}
                  reload={selection.reload}
                />
              </section>
            )}
        </PrivateImportedFindingDetail>
      )}
    </section>
  );
}
