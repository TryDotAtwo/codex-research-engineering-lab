import { FindingFixLink } from "./fix-detail";
import { useProposedUI } from "./validation-preview/preview-context";
import { ThumbDown as ThumbDownIcon } from "@oai/ds/icons/thumb-down";
import { ThumbUp as ThumbUpIcon } from "@oai/ds/icons/thumb-up";
import { FindingTriageContext } from "./validation-preview/proposal";
import { FindingStatusEditor } from "./workbench/finding-status-editor";
import { isCanonicalFindingId } from "./published-finding";
import { PublishedFindingSources } from "./published-finding-sources";
import { CanonicalFindingEntry } from "./canonical-finding-detail";
import { useContextQueryKey } from "./validation-preview/use-repository-context";
import type { components } from "@oai/aardvark-client/components";
import { Check } from "@oai/ds/icons/check";
import { Github } from "@oai/ds/icons/github";
import { Link } from "@oai/ds/icons/link";
import { Button } from "@oai/ds/ui/button";
import { usePageView } from "./use-page-view";
import { ActionError, RequestRetry, RequestState } from "./ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation } from "react-router";

import {
  copyText,
  DefenseFactoryRequestError,
  getShareUrl,
  logSecurityEvent,
  securityClient,
} from "./client";
import { useCloud, useFindingDetailDesign } from "./app-context";
import { ExternalLink } from "./link";
import { useFindingPatch } from "./patch-model";
import {
  CommitFindingArchiveBanner,
  CommitFindingMetadata,
  CommitFindingPatch,
  CommitFindingReport,
  CommitFindingViewToggle,
  isFindingPatchPending,
} from "./workbench/commit-finding-content";
import {
  FindingDetailHeading,
  FindingDetailToolbar,
} from "./workbench/finding-detail-layout";
import { WorkbenchState } from "./workbench/layout";
import { findingPreview, matchesRepositoryScope } from "./finding-preview";
import { FindingDetailLoading } from "./workbench/finding-detail-loading";
import { RepositoryFindingDetail } from "./workbench/repository-finding-detail";
import { ImportedFindingDetail } from "./workbench/imported-finding-detail";
import { useFindingRemediation } from "./workbench/suggested-fix";

export function FindingDetail(props: {
  id: string;
  repositoryId?: string | null;
  repositoryUrl?: string | null;
}) {
  const cloud = useCloud();
  const design = useFindingDetailDesign();
  if (
    cloud.externalFindingsEnabled &&
    cloud.identity?.workspaceId &&
    !props.repositoryId &&
    !props.repositoryUrl &&
    isCanonicalFindingId(props.id)
  ) {
    return (
      <>
        <LegacyFindingDetail {...props} workspaceSources={cloud.canonicalFindingsEnabled} />
        <PublishedFindingSources id={props.id} />
      </>
    );
  }
  return cloud.canonicalFindingsEnabled &&
    (!cloud.externalFindingsEnabled || (design && !isCanonicalFindingId(props.id))) ? (
    <CanonicalFindingEntry {...props} />
  ) : (
    <LegacyFindingDetail {...props} />
  );
}

function LegacyFindingDetail({
  id,
  workspaceSources = false,
  repositoryId = null,
  repositoryUrl = null,
}: {
  id: string;
  repositoryId?: string | null;
  repositoryUrl?: string | null;
  workspaceSources?: boolean;
}) {
  const cloud = useCloud();
  const location = useLocation();
  const cache = useQueryClient();
  const {
    data: finding,
    isPending,
    isFetching,
    isFetchedAfterMount,
    error,
    refetch,
  } = useQuery({
    queryKey: ["finding", cloud.accountId, cloud.identity?.userId, id],
    queryFn: () =>
      securityClient.request({
        operation: "findings_get",
        parameters: {
          path: { finding_id: id },
          query: { api_version: "v2", view: "report" },
        },
      }),
    staleTime: 15_000,
    refetchOnMount: "always",
    refetchInterval: (query) => {
      const commit = query.state.data?.commit_detail;
      return commit && isFindingPatchPending(commit) ? 4_000 : false;
    },
  });
  const sourcePage =
    (["overview", "findings", "repository", "scan_findings"] as const).find(
      (value) => value === location.state?.findingSourcePage,
    ) ?? "direct";
  usePageView(
    finding &&
      isFetchedAfterMount &&
      !error &&
      matchesRepositoryScope(finding, repositoryId, repositoryUrl)
      ? {
          page: "finding",
          findingId: finding.id,
          repoId: finding.repo_id,
          repoConnectorId: finding.repo_connector_id ?? undefined,
          sourceKind:
            finding.source.kind === "imported"
              ? undefined
              : finding.source.kind,
          sourcePage,
        }
      : null,
    id,
  );
  const accessLost =
    error instanceof DefenseFactoryRequestError &&
    ([401, 403, 404].includes(error.status ?? 0) ||
      ["not_found", "permission_denied", "unauthenticated"].includes(
        error.category ?? "",
      ));
  const loadKey = JSON.stringify([cloud.accountId, cloud.identity?.userId, id]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  useEffect(() => {
    if (isFetchedAfterMount && !error) setLoadedKey(loadKey);
    else if (accessLost) setLoadedKey(null);
  }, [isFetchedAfterMount, error, accessLost, loadKey]);
  if (isPending || (isFetching && !isFetchedAfterMount))
    return (
      <FindingDetailLoading
        finding={findingPreview(
          cache,
          cloud.accountId,
          cloud.identity?.userId,
          id,
          repositoryId,
          repositoryUrl,
        )}
      />
    );
  // A mixed issue can have a native representative and no generic imported
  // detail. Its versioned source list is independently authorized.
  if (
    workspaceSources &&
    error instanceof DefenseFactoryRequestError &&
    error.status === 404
  ) {
    return (
      <section className="df-finding-detail">
        <FindingDetailToolbar />
        <h1>
          <FormattedMessage
            id="defenseFactory.publication.sharedIssue"
            defaultMessage="Finding {id}"
            description="Heading for a shared issue without an imported representative."
            values={{ id }}
          />
        </h1>
      </section>
    );
  }
  if (
    (error && (accessLost || loadedKey !== loadKey)) ||
    !finding ||
    !matchesRepositoryScope(finding, repositoryId, repositoryUrl)
  )
    return (
      <section className="df-finding-detail">
        <FindingDetailToolbar />
        <WorkbenchState
          variant="panel"
          action={
            <RequestRetry retrying={isFetching} retry={() => refetch()} />
          }
        >
          <FormattedMessage
            id="codex.security.findings.detail.unavailable"
            defaultMessage="This finding could not be loaded."
            description="Privacy-preserving error when a Security finding is unavailable or inaccessible."
          />
        </WorkbenchState>
      </section>
    );
  return (
    <>
      {error && (
        <RequestState error={error} retry={() => refetch()}>
          This finding couldn’t be refreshed. Your changes are still here.
        </RequestState>
      )}
      {finding.source.kind === "imported" ? (
        <ImportedFindingDetail key={loadKey} finding={finding} />
      ) : finding.commit_detail ? (
        <CommitFinding
          key={finding.commit_detail.hid}
          finding={finding.commit_detail}
          canonicalFindingId={finding.canonical_finding_id}
          title={finding.title}
          findingId={finding.id}
          repoId={finding.repo_id}
          refresh={() => refetch()}
        />
      ) : (
        <RepositoryFindingDetail key={loadKey} finding={finding} />
      )}
    </>
  );
}

function CommitFinding({
  findingId,
  repoId,
  finding,
  title,
  refresh,
  canonicalFindingId,
}: {
  title: string;
  findingId: string;
  repoId: string;
  finding: components["schemas"]["ScanFindingResponse"];
  refresh: () => Promise<unknown>;
  canonicalFindingId?: string | null;
}) {
  const { remediationEnabled } = useCloud();
  const proposed = useProposedUI();
  const location = useLocation();
  const contextKey = useContextQueryKey(repoId);
  const falsePositive = proposed && finding.status === "false_positive";
  const remediationFindingId = falsePositive ? null : canonicalFindingId;
  const fix = useFindingRemediation(remediationFindingId);
  const legacyFixAvailable =
    !remediationEnabled ||
    !remediationFindingId ||
    (fix.query.isSuccess && fix.query.isFetchedAfterMount && !fix.available);
  const cache = useQueryClient();
  const intl = useIntl();
  const [showPatch, setShowPatch] = useState(false);
  const patch = useFindingPatch(
    finding,
    showPatch && legacyFixAvailable,
    refresh,
  );
  const task = finding.proposed_patch?.latest_task;
  const pullRequestUrl = patch.query.data
    ? patch.query.data.pull_request_url
    : task?.pull_request_url;
  const hasPatch = patch.query.data
    ? Boolean(patch.query.data.diff)
    : (task?.patch_generation_success ??
      finding.proposed_patch?.success ??
      false);
  const showLegacyPatchAction =
    legacyFixAvailable && (hasPatch || !remediationEnabled);
  const patchPending = isFindingPatchPending(finding);
  const {
    mutate: update,
    mutateAsync: updateAsync,
    error,
    isPending,
    variables: updateBody,
  } = useMutation({
    mutationFn: (body: components["schemas"]["ScanFindingUpdate"]) =>
      securityClient.request({
        operation: "findings_update",
        parameters: { path: { id: finding.hid } },
        requestBody: { ...body, version: body.version ?? finding.version },
      }),
    onError: async (error) => {
      if (
        error instanceof DefenseFactoryRequestError &&
        (error.status === 409 || error.status === 412)
      ) {
        await Promise.all([
          refresh(),
          cache.invalidateQueries({ queryKey: [...contextKey, "notes"] }),
        ]);
      }
    },
    onSuccess: async () => {
      await Promise.all([
        refresh(),
        cache.invalidateQueries({ queryKey: [...contextKey, "notes"] }),
        cache.invalidateQueries({ queryKey: ["findings"] }),
        cache.invalidateQueries({ queryKey: ["overview"] }),
      ]);
    },
  });
  const requestingFix =
    isPending && updateBody?.manual_patch_requested === true;
  const {
    mutate: createPr,
    error: prError,
    isPending: creatingPr,
  } = useMutation({
    mutationFn: () =>
      securityClient.request({
        operation: "findings_create_pr",
        parameters: { path: { id: finding.hid } },
        requestBody: { mode: "draft" },
      }),
    onSuccess: async () => {
      await Promise.all([
        refresh(),
        cache.invalidateQueries({ queryKey: patch.queryKey }),
      ]);
    },
  });
  const {
    mutate: copy,
    error: copyError,
    isSuccess: copied,
    isPending: copying,
    reset: resetCopy,
  } = useMutation({
    mutationFn: async () => {
      await copyText(
        await getShareUrl(`${location.pathname}${location.search}`),
      );
      logSecurityEvent({
        name: "CodexSecurityFindingLinkCopied",
        data: {
          scanFindingId: finding.id,
          scanFindingDisplayId: finding.hid,
          status: finding.status,
          criticality: finding.criticality,
          patchGenerated:
            finding.commit_analysis?.proposed_patch_generated === true,
          sourcePage: "detail",
        },
      });
    },
  });
  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(resetCopy, 2_000);
    return () => clearTimeout(timeout);
  }, [copied, resetCopy]);
  const copyLinkLabel = copied
    ? intl.formatMessage({
        id: "codex.security.findings.detail.link.copied",
        defaultMessage: "Link copied",
        description:
          "Tooltip and accessible confirmation after copying the finding link. Briefly replaces Copy link.",
      })
    : intl.formatMessage({
        id: "defenseFactory.plugin.copyFindingLink",
        defaultMessage: "Copy link",
        description: "Copy the shareable finding URL",
      });
  function viewPatch() {
    if (!showPatch)
      logSecurityEvent({
        name: "CodexSecurityPatchExpanded",
        data: {
          scanFindingId: finding.id,
          scanFindingDisplayId: finding.hid,
          status: finding.status,
          criticality: finding.criticality,
          patchGenerated:
            finding.commit_analysis?.proposed_patch_generated === true,
          patchId: finding.proposed_patch?.id,
          patchStatus: finding.proposed_patch?.status,
          patchGenerationSuccess:
            finding.proposed_patch?.latest_task?.patch_generation_success ??
            undefined,
          patchGenerationFailureReason:
            finding.proposed_patch?.latest_task
              ?.patch_generation_failure_reason ?? undefined,
        },
      });
    setShowPatch(true);
  }
  const {
    mutate: feedback,
    error: feedbackError,
    isSuccess: feedbackSaved,
    isPending: feedbackPending,
  } = useMutation({
    mutationFn: (rating: "thumbs_up" | "thumbs_down") =>
      securityClient.request({
        operation: "findings_feedback",
        parameters: { path: { id: finding.hid } },
        requestBody: { thumb_rating: rating },
      }),
  });
  return (
    <section className="df-finding-detail">
      <FindingDetailToolbar
        title={title}
        actions={
          <>
            <ActionError
              tooltip={copyLinkLabel}
              error={copyError}
              message={
                <FormattedMessage
                  id="defenseFactory.finding.error.copy"
                  defaultMessage="The link couldn’t be copied. Please try again."
                  description="Error anchored to the finding link action after copying fails. Click the same icon to retry."
                />
              }
            >
              <Button
                color="secondary"
                variant="ghost"
                size="md"
                uniform
                pill
                aria-label={copyLinkLabel}
                disabled={copying}
                onClick={() => {
                  if (!copied) copy();
                }}
              >
                {copied ? <Check aria-hidden /> : <Link aria-hidden />}
              </Button>
            </ActionError>
            {!falsePositive &&
            canonicalFindingId &&
            fix.query.data?.latest_patch ? (
              <FindingFixLink
                canonicalFindingId={canonicalFindingId}
                remediation={fix}
              />
            ) : null}
            {!falsePositive && (pullRequestUrl || showLegacyPatchAction) ? (
              <>
                {pullRequestUrl ? (
                  <ExternalLink
                    className="inline-flex min-h-7 items-center gap-1 px-2 text-xs text-secondary hover:text-primary"
                    href={pullRequestUrl}
                  >
                    <Github className="size-4" aria-hidden />
                    <FormattedMessage
                      id="defenseFactory.plugin.viewPr"
                      defaultMessage="View pull request"
                      description="Open the existing fix pull request"
                    />
                  </ExternalLink>
                ) : hasPatch ? (
                  <ActionError
                    error={prError}
                    message={
                      <FormattedMessage
                        id="defenseFactory.finding.error.pullRequest"
                        defaultMessage="The draft pull request couldn’t be created. Please try again."
                        description="Error anchored to the create pull request button after creation fails. Click the same button to retry."
                      />
                    }
                  >
                    <Button
                      color="secondary"
                      variant="soft"
                      size="md"
                      pill
                      onClick={() => {
                        logSecurityEvent({
                          name: "CodexSecurityCreateDraftPrClicked",
                          data: {
                            scanFindingId: finding.id,
                            scanFindingDisplayId: finding.hid,
                            patchId: finding.proposed_patch?.id,
                            repoId: finding.repo_id,
                            scanConfigurationId:
                              finding.configured_scan_id ?? undefined,
                            requestedMode: "draft",
                            sourcePage: "detail",
                          },
                        });
                        createPr();
                      }}
                      loading={creatingPr}
                      disabled={isPending}
                    >
                      <Github className="size-4" aria-hidden />
                      <FormattedMessage
                        id="defenseFactory.plugin.createPr"
                        defaultMessage="Create draft pull request"
                        description="Create a draft pull request for the generated fix"
                      />
                    </Button>
                  </ActionError>
                ) : (
                  <ActionError
                    tooltip={intl.formatMessage({
                      id: "codex.security.findings.detail.fix.action.tooltip",
                      defaultMessage:
                        "Prepare code changes to review before creating a pull request.",
                      description:
                        "Tooltip explaining the Fix button on a finding. It prepares suggested changes, not an automatic repository edit or pull request.",
                    })}
                    error={updateBody?.manual_patch_requested ? error : null}
                    message={
                      <FormattedMessage
                        id="defenseFactory.finding.error.fix"
                        defaultMessage="The fix couldn’t be requested. Please try again."
                        description="Error anchored to the Fix button after requesting a suggested patch fails."
                      />
                    }
                  >
                    <Button
                      color="secondary"
                      variant="soft"
                      size="md"
                      pill
                      disabled={isPending || patchPending}
                      loading={patchPending || requestingFix}
                      onClick={() => {
                        update({ manual_patch_requested: true });
                        viewPatch();
                      }}
                    >
                      {patchPending || requestingFix ? (
                        <FormattedMessage
                          id="codex.security.findings.detail.fix.working.action"
                          defaultMessage="Working…"
                          description="Disabled Fix button while code changes are being prepared for review. No repository changes have been applied."
                        />
                      ) : (
                        <FormattedMessage
                          id="codex.security.findings.detail.fix.start.action"
                          defaultMessage="Fix"
                          description="Request a suggested code change for this finding to review before creating a pull request. Does not apply changes to the repository."
                        />
                      )}
                    </Button>
                  </ActionError>
                )}
              </>
            ) : null}
          </>
        }
      />
      <div className="df-finding-detail-notice">
        <CommitFindingArchiveBanner finding={finding} />
      </div>
      <span role="status" className="sr-only">
        {copied ? copyLinkLabel : null}
      </span>

      <div className="df-finding-detail-grid df-finding-detail-editable-grid">
        <div className="df-finding-detail-header">
          <FindingDetailHeading
            title={title}
            status={finding.status}
            updatedAt={finding.updated_at}
          />
          {legacyFixAvailable ? (
            <CommitFindingViewToggle
              showPatch={showPatch}
              onShowReport={() => setShowPatch(false)}
              onShowPatch={viewPatch}
              patchAvailable={
                Boolean(finding.proposed_patch) || patchPending || showPatch
              }
            />
          ) : null}
        </div>
        <aside className="df-finding-detail-aside">
          <CommitFindingMetadata
            finding={finding}
            statusAttribution={
              proposed && finding.resolution_set_by_email
                ? `Updated by ${finding.resolution_set_by_email}`
                : undefined
            }
            busy={isPending || creatingPr}
            onUpdate={updateAsync}
            statusEditor={
              proposed ? (
                <FindingStatusEditor
                  status={finding.status}
                  reason={finding.resolution_reason ?? null}
                  disabled={isPending || creatingPr}
                  onSave={(status, reason) =>
                    updateAsync({ status, resolution_reason: reason })
                  }
                />
              ) : undefined
            }
          />
        </aside>
        <div className="df-finding-detail-main">
          <div className="min-w-0">
            {showPatch && legacyFixAvailable ? (
              <CommitFindingPatch
                finding={finding}
                content={patch}
                requestPending={requestingFix}
                canRequestFix={!remediationEnabled}
              />
            ) : (
              <CommitFindingReport finding={finding} />
            )}
          </div>
          {proposed ? (
            <FindingTriageContext
              id={finding.id}
              repoId={repoId}
              disabled={isPending || creatingPr}
              falsePositive={falsePositive}
              findingVersion={finding.version}
              onAddReason={(resolution_reason, version) =>
                updateAsync({
                  status: "false_positive",
                  resolution_reason,
                  version,
                })
              }
            />
          ) : (
            <div
              role="group"
              aria-label={intl.formatMessage({
                id: "codex.security.findings.detail.feedback.group.label",
                defaultMessage: "Give feedback on this finding",
                description:
                  "Accessible label for feedback controls on a Security finding.",
              })}
              className="flex items-center gap-1"
            >
              <Button
                color="secondary"
                variant="ghost"
                size="md"
                uniform
                disabled={feedbackPending}
                aria-label={intl.formatMessage({
                  id: "codex.security.findings.detail.feedback.positive.label",
                  defaultMessage: "Give thumbs up feedback",
                  description:
                    "Accessible label for positive finding feedback.",
                })}
                onClick={() => feedback("thumbs_up")}
              >
                <ThumbUpIcon className="icon-sm" aria-hidden />
              </Button>
              <Button
                color="secondary"
                variant="ghost"
                size="md"
                uniform
                disabled={feedbackPending}
                aria-label={intl.formatMessage({
                  id: "codex.security.findings.detail.feedback.negative.label",
                  defaultMessage: "Give thumbs down feedback",
                  description:
                    "Accessible label for negative finding feedback.",
                })}
                onClick={() => feedback("thumbs_down")}
              >
                <ThumbDownIcon className="icon-sm" aria-hidden />
              </Button>
              {feedbackError ? (
                <span role="alert" className="text-sm text-secondary">
                  <FormattedMessage
                    id="defenseFactory.finding.error.feedback"
                    defaultMessage="Feedback not saved. Try again."
                    description="Failure beside the finding feedback controls. Either thumb button retries the selected rating."
                  />
                </span>
              ) : feedbackSaved ? (
                <span
                  role="status"
                  className="text-token-text-secondary text-sm"
                >
                  <FormattedMessage
                    id="defenseFactory.plugin.feedbackSaved"
                    defaultMessage="Feedback saved"
                    description="Feedback was submitted"
                  />
                </span>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
