import { CheckCircle } from "@oai/ds/icons/check-circle";
import { Checkbox } from "@oai/ds/ui/checkbox";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import { Modal } from "@oai/ds/ui/modal";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { useQueryClient } from "@tanstack/react-query";
import { Toast } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";

import { useCloud } from "./app-context";
import {
  SECURITY_REVIEW_BATCH_SIZE,
  reviewSelection,
  matchingReviewSelection,
  toggleMatchingReviews,
  reviewStatuses,
  supportsSecurityReview,
  type ReviewRepository,
  type ReviewStatus,
} from "./bulk-security-review-model";
import { DefenseFactoryRequestError, securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import { canSetUpFirstUseReviews } from "./first-use-review-setup";
import { scanQueryIdentityKey } from "./scan-list-queries";
import { useDebouncedValue } from "./use-debounced-value";
import { useRepositoryCatalog } from "./use-repository-catalog";
import {
  WorkbenchButton as Button,
  WorkbenchSearchInput,
} from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";
import { WorkbenchLoading } from "./workbench/layout";
import { WorkbenchPagination } from "./workbench/pagination";

export const securityReviewSetupPermissionMessage = defineMessage({
  id: "defenseFactory.securityReview.bulk.permission",
  defaultMessage:
    "To set up PR reviews, you need access to Security Reviews and must be a workspace owner or admin.",
  description:
    "Guidance when the caller cannot manage bulk Security Review settings.",
});

const statusMessages = defineMessages({
  policy_blocked: {
    id: "defenseFactory.securityReview.bulk.policyBlocked",
    defaultMessage: "Automatic review is disabled by repository policy",
    description:
      "A repository-wide Security Review policy blocks automatic reviews and must be changed in individual settings before bulk enablement.",
  },
  ready: {
    id: "defenseFactory.securityReview.bulk.ready",
    defaultMessage: "Ready to enable",
    description:
      "Repository is authorized and can be selected for bulk Security Review enablement.",
  },
  enabled: {
    id: "defenseFactory.securityReview.bulk.enabled",
    defaultMessage: "Enabled",
    description:
      "Security Review is already enabled for workspace members or for everyone on this repository.",
  },
  previously_enabled: {
    id: "defenseFactory.securityReview.bulk.previouslyEnabled",
    defaultMessage: "Previously enabled. Reopen the dialog to enable it again.",
    description:
      "A repository was confirmed enabled earlier in this dialog but is now disabled. A retry should respect the newer setting.",
  },
  forbidden: {
    id: "defenseFactory.securityReview.bulk.forbidden",
    defaultMessage: "Workspace funding or repository permission required",
    description:
      "The server refused bulk Security Review access to this repository; it may belong to another funding workspace.",
  },
  funding_required: {
    id: "defenseFactory.securityReview.bulk.funding",
    defaultMessage: "Funding setup required",
    description:
      "This repository needs funding configuration before bulk Security Review can be enabled.",
  },
  conflict: {
    id: "defenseFactory.securityReview.bulk.conflict",
    defaultMessage: "Settings changed. Check again before retrying.",
    description:
      "Concurrent changes prevented Security Review enablement for this repository.",
  },
  unavailable: {
    id: "defenseFactory.securityReview.bulk.unavailable",
    defaultMessage: "Could not confirm. Check again before retrying.",
    description:
      "Security Review state or the outcome of an update is unknown; a fresh read is required before another update.",
  },
  unsupported: {
    id: "defenseFactory.securityReview.bulk.unsupported",
    defaultMessage: "Not supported in bulk",
    description:
      "Repository provider or ID is not supported by the bulk Security Review API.",
  },
});

export function BulkSecurityReview({
  repositories,
  onSetupReady,
  onEnabled,
  headerAction = false,
}: {
  headerAction?: boolean;
  repositories: ReviewRepository[];
  onSetupReady?: () => void;
  onEnabled?: () => void;
}) {
  const cloud = useCloud();
  if (
    cloud.securityReviewEnabled !== true ||
    cloud.securityReviewRolloutEnabled !== true ||
    cloud.securityReviewBatchEnabled !== true ||
    !cloud.identity?.workspaceId
  )
    return null;
  return (
    <BulkSecurityReviewButton
      key={`${cloud.accountId}:${cloud.identity.workspaceId}:${cloud.identity.userId}`}
      repositories={repositories}
      headerAction={headerAction}
      isMember={cloud.isWorkspaceAdmin === false}
      onSetupReady={canSetUpFirstUseReviews(cloud) ? onSetupReady : undefined}
      onEnabled={onEnabled}
    />
  );
}

function BulkSecurityReviewButton({
  repositories,
  isMember,
  onSetupReady,
  onEnabled,
  headerAction,
}: {
  headerAction: boolean;
  repositories: ReviewRepository[];
  isMember: boolean;
  onSetupReady?: () => void;
  onEnabled?: () => void;
}) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<ReviewRepository[]>([]);
  const [busy, setBusy] = useState(false);
  const [enabledCount, setEnabledCount] = useState(0);
  function show(repos: ReviewRepository[]) {
    setEnabledCount(0);
    setSnapshot([...new Map(repos.map((repo) => [repo.id, repo])).values()]);
    setOpen(true);
  }
  useEffect(() => {
    if (!open && onSetupReady && repositories.length > 0) {
      show(repositories);
      onSetupReady();
    }
  }, [open, onSetupReady, repositories]);
  const title = (
    <FormattedMessage
      id="security.firstScan.reviews"
      defaultMessage="Set up PR reviews"
      description="Start configuring automatic pull request reviews."
    />
  );
  const setupButton = (
    <Button
      color={headerAction ? "primary" : "outlineSurface"}
      radius={headerAction ? "full" : undefined}
      disabled={isMember}
    >
      {headerAction ? (
        <FormattedMessage
          id="defenseFactory.repositories.setupPRReviews"
          defaultMessage="Setup PR Reviews"
          description="Primary action on the Repositories page to set up pull request reviews."
        />
      ) : (
        <FormattedMessage
          id="security.firstScan.reviews"
          defaultMessage="Set up PR reviews"
          description="Start configuring automatic pull request reviews."
        />
      )}
    </Button>
  );
  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (next) show(repositories);
        else setOpen(false);
      }}
    >
      {isMember ? (
        <Tooltip
          content={
            <FormattedMessage {...securityReviewSetupPermissionMessage} />
          }
        >
          <span className="inline-flex" tabIndex={0}>
            {setupButton}
          </span>
        </Tooltip>
      ) : (
        <Modal.Trigger>{setupButton}</Modal.Trigger>
      )}
      <Modal.Content
        portalClassName="df-modal-portal"
        maxWidth={headerAction ? 600 : 720}
        className={
          headerAction
            ? "df-add-repositories absolute! inset-y-0! right-0! left-auto! h-full max-h-full! w-full max-w-[600px] rounded-[12px] border border-strong bg-surface shadow-none!"
            : undefined
        }
        backdrop="fade"
      >
        {headerAction ? (
          <div className="flex shrink-0 flex-col gap-1 px-6 pt-4">
            <Modal.Title className="m-0!">{title}</Modal.Title>
            <Modal.Description>
              <FormattedMessage
                id="defenseFactory.repositories.setupPRReviews.description"
                defaultMessage="Choose repositories to enable security PR reviews."
                description="Instructions shown below the PR review setup drawer title."
              />
            </Modal.Description>
          </div>
        ) : (
          <Modal.Header>
            <Modal.Title>{title}</Modal.Title>
          </Modal.Header>
        )}
        {open && (
          <BulkSecurityReviewBody
            discoverRepositories={headerAction}
            pickerLayout={headerAction}
            repositories={snapshot}
            onUpdated={
              headerAction
                ? () => {
                    void cache.invalidateQueries({
                      queryKey: [
                        "repository-review-membership",
                        ...scanQueryIdentityKey(cloud),
                      ],
                    });
                    void cache.invalidateQueries({
                      queryKey: ["repository-security-review"],
                    });
                  }
                : undefined
            }
            isMember={isMember}
            onEnabled={onEnabled}
            onBusyChange={setBusy}
            onSuccess={
              headerAction
                ? (count) => {
                    setEnabledCount(count);
                    setOpen(false);
                  }
                : undefined
            }
            onClose={() => setOpen(false)}
          />
        )}
      </Modal.Content>
      {enabledCount > 0 && (
        <Toast.Provider>
          <Toast.Root
            type="foreground"
            onOpenChange={(open) => {
              if (!open) setEnabledCount(0);
            }}
            className="flex items-center gap-2 rounded-xl border border-default bg-surface px-4 py-3 text-sm text-primary shadow-lg"
          >
            <CheckCircle className="size-4 shrink-0" aria-hidden="true" />
            <Toast.Title>
              <FormattedMessage
                id="defenseFactory.repositories.setupPRReviews.success"
                defaultMessage="PR reviews enabled for {count, plural, one {# repository} other {# repositories}}."
                description="Success toast after enabling automatic PR reviews on the submitted repositories."
                values={{ count: enabledCount }}
              />
            </Toast.Title>
          </Toast.Root>
          <Toast.Viewport className="fixed right-4 bottom-4 z-50 m-0 w-max max-w-[calc(100%-2rem)] list-none p-0" />
        </Toast.Provider>
      )}
    </Modal>
  );
}

export function BulkSecurityReviewBody({
  repositories,
  isMember,
  onBusyChange,
  onEnabled,
  onClose,
  inline,
  initialSelection,
  onUpdated,
  onSuccess,
  enableLabel,
  pickerLayout = false,
  discoverRepositories = false,
}: {
  repositories: ReviewRepository[];
  isMember: boolean;
  onBusyChange?: (busy: boolean) => void;
  onEnabled?: () => void;
  onClose: () => void;
  inline?: {
    search: (selectedCount: number) => ReactNode;
    term: string;
    pending: boolean;
    catalogFeedback: ReactNode;
    onComplete: (repositories: ReviewRepository[]) => void;
    onSelectionCountChange: (count: number) => void;
  };
  initialSelection?: string[];
  onUpdated?: () => void;
  onSuccess?: (count: number) => void;
  enableLabel?: string;
  pickerLayout?: boolean;
  discoverRepositories?: boolean;
}) {
  const intl = useIntl();
  const searchLabel = intl.formatMessage({
    id: "defenseFactory.repositories.add.search",
    defaultMessage: "Find a repository",
    description: "Search the repository picker.",
  });
  const [search, setSearch] = useState("");
  const term = useDebouncedValue(search.trim(), 250);
  const catalog = useRepositoryCatalog(term, discoverRepositories && !isMember);
  const searchPending = discoverRepositories && term !== search.trim();
  const { fetchNextPage, hasNextPage, isFetching, isFetchNextPageError } =
    catalog;
  const catalogRows = discoverRepositories
    ? [
        ...new Map(
          [
            ...repositories,
            ...catalog.repositories.map((repo) => ({
              id: repo.id,
              name: repo.repository_full_name,
            })),
          ].map((repo) => [repo.id, repo]),
        ).values(),
      ].filter((repo) => repo.name.toLowerCase().includes(term.toLowerCase()))
    : repositories;
  const keepSelection = !!inline || discoverRepositories;
  const searchTerm = inline?.term ?? (discoverRepositories ? term : undefined);
  const [page, setPage] = useState(0);
  const [statuses, setStatuses] = useState<Record<string, ReviewStatus>>({});
  const [checkedPage, setCheckedPage] = useState<string>();
  const [selected, setSelected] = useState(new Set<string>());
  const [phase, setPhase] = useState<"checking" | "ready" | "saving">(
    "checking",
  );
  const [error, setError] = useState<
    "permission" | "unavailable" | "unknown" | null
  >(null);
  const [attempted, setAttempted] = useState(false);
  const sequence = useRef(0);
  const enableSequence = useRef(0);
  const saving = useRef(false);
  const previouslyEnabled = useRef(new Set<string>());
  const lastSubmission = useRef(new Set<string>());
  // Keep checked repositories visible across catalog searches. Only explicitly
  // requested, subsequently confirmed repositories can appear in the receipt.
  const selectedRows = useRef(new Map<string, ReviewRepository>());
  const requested = useRef(new Map<string, ReviewRepository>());
  const confirmedRequests = useRef(new Set<string>());
  const reportedActivation = useRef(false);
  const completed = useRef(false);
  const previousTerm = useRef(searchTerm);
  if (previousTerm.current !== searchTerm) {
    previousTerm.current = searchTerm;
    if (page !== 0) setPage(0);
  }
  const retained = keepSelection
    ? [...selectedRows.current.values()].filter(
        (repo) =>
          selected.has(repo.id) ||
          requested.current.has(repo.id) ||
          lastSubmission.current.has(repo.id),
      )
    : [];
  const retainedIds = new Set(retained.map((repo) => repo.id));
  const available = retained.length
    ? catalogRows.filter((repo) => !retainedIds.has(repo.id))
    : catalogRows;
  const capacity = SECURITY_REVIEW_BATCH_SIZE - retained.length;
  // GitHub catalog batches and eligibility pages have different sizes.
  const needsCatalogPage =
    discoverRepositories &&
    hasNextPage &&
    available.length < (page + 1) * capacity;
  const discovering =
    discoverRepositories &&
    (searchPending ||
      isFetching ||
      (needsCatalogPage && !isFetchNextPageError));
  useEffect(() => {
    if (
      needsCatalogPage &&
      !searchPending &&
      !isFetching &&
      !isFetchNextPageError &&
      phase !== "saving"
    ) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [
    fetchNextPage,
    isFetching,
    isFetchNextPageError,
    needsCatalogPage,
    phase,
    searchPending,
  ]);
  const pages = capacity
    ? Math.max(1, Math.ceil(available.length / capacity))
    : 1;
  const shownPage = Math.min(page, pages - 1);
  const pageRows = available.slice(
    shownPage * capacity,
    (shownPage + 1) * capacity,
  );
  // Selections from another search stay visible. Keep on-screen results in
  // catalog order, and reserve space for the pinned rows in every API batch.
  const catalogOrder = new Map(
    catalogRows.map((repo, index) => [repo.id, index]),
  );
  const visible = retained.length
    ? [...retained, ...pageRows].sort(
        (a, b) =>
          (catalogOrder.get(a.id) ?? -1) - (catalogOrder.get(b.id) ?? -1),
      )
    : pageRows;
  const visibleKey = JSON.stringify(visible.map((repo) => repo.id).sort());
  const Body = inline ? "div" : Modal.Body;
  const Footer = inline ? "div" : Modal.Footer;
  const selection = reviewSelection(selected, visible, statuses);
  const selectedCount = selection.length;
  const onSelectionCountChange = inline?.onSelectionCountChange;
  useEffect(() => {
    // Keep the last verified count while catalog searches recheck the pinned selections.
    if (phase === "ready") onSelectionCountChange?.(selectedCount);
  }, [onSelectionCountChange, phase, selectedCount]);
  useEffect(() => () => onSelectionCountChange?.(0), [onSelectionCountChange]);
  const { matching, eligible, checked, hidden } = matchingReviewSelection(
    visible,
    pickerLayout ? search : "",
    statuses,
    selection,
  );
  const loadingPage =
    pickerLayout &&
    (discovering ||
      phase === "checking" ||
      (checkedPage !== visibleKey && !error));
  const busy = phase !== "ready" || loadingPage;
  const showRepositories =
    !loadingPage && !error && (pickerLayout || visible.length > 0);
  // Keep the direct setup picker focused on repositories that still need review setup.
  // Other non-ready states remain visible so callers can see why they are blocked.
  const matchingRows = discoverRepositories
    ? matching.filter((repo) => statuses[repo.id] !== "enabled")
    : matching;
  const confirmed = visible.filter(
    (repo) =>
      statuses[repo.id] === "enabled" &&
      (!discoverRepositories || lastSubmission.current.has(repo.id)),
  ).length;

  function recordResults(
    ids: string[],
    response: DefenseFactoryResponse<"security_review_query">,
    afterEnable = false,
  ) {
    const results = reviewStatuses(ids, response);
    for (const id of ids) {
      if (results[id] === "enabled") previouslyEnabled.current.add(id);
      else if (results[id] === "ready" && previouslyEnabled.current.has(id))
        results[id] = "previously_enabled";
    }
    if (
      (afterEnable || !reportedActivation.current) &&
      Object.values(results).includes("enabled")
    ) {
      reportedActivation.current = true;
      onEnabled?.();
    }
    return results;
  }

  function confirmRequested(results: Record<string, ReviewStatus>) {
    if (!inline) return;
    for (const [id, status] of Object.entries(results)) {
      if (!requested.current.has(id)) continue;
      if (status === "enabled") confirmedRequests.current.add(id);
      else if (status === "previously_enabled" || status === "policy_blocked")
        confirmedRequests.current.delete(id);
    }
    if (!confirmedRequests.current.size) return;
    if (
      !completed.current &&
      confirmedRequests.current.size === requested.current.size
    ) {
      completed.current = true;
      inline.onComplete([...requested.current.values()]);
    }
  }

  async function check() {
    const request = ++sequence.current;
    setPhase("checking");
    if (!keepSelection) setSelected(new Set());
    setError(null);
    const ids = visible.map((repo) => repo.id).filter(supportsSecurityReview);
    const next: Record<string, ReviewStatus> = Object.fromEntries(
      visible
        .filter((repo) => !supportsSecurityReview(repo.id))
        .map((repo) => [repo.id, "unsupported"]),
    );
    setStatuses(next);
    if (isMember) {
      setError("permission");
      setPhase("ready");
      return;
    }
    try {
      if (ids.length) {
        const response = await securityClient.request({
          operation: "security_review_query",
          requestBody: { repositories: ids },
        });
        if (request !== sequence.current) return;
        Object.assign(next, recordResults(ids, response));
      }
      setStatuses(next);
      confirmRequested(next);
      if (initialSelection)
        setSelected(
          new Set(initialSelection.filter((id) => next[id] === "ready")),
        );
    } catch (cause) {
      if (request !== sequence.current) return;
      const status =
        cause instanceof DefenseFactoryRequestError ? cause.status : undefined;
      setError(status === 401 || status === 403 ? "permission" : "unavailable");
    } finally {
      if (request === sequence.current) {
        setCheckedPage(visibleKey);
        setPhase("ready");
      }
    }
  }

  useEffect(() => {
    // A catalog refresh may change the visible page while setup is saving.
    // Do not let that read replace the pending mutation or its outcome.
    if (!discovering && (!discoverRepositories || !saving.current || isMember))
      void check();
    return () => {
      sequence.current++;
    };
    // Refresh eligibility whenever the checked page changes, including a new
    // search in either picker. The legacy modal keeps a fixed snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discovering, visibleKey, isMember]);
  useEffect(
    () => () => {
      enableSequence.current++;
    },
    [isMember],
  );

  async function enable() {
    if (saving.current || busy || discovering || error || !selection.length)
      return;
    saving.current = true;
    onBusyChange?.(true);
    setPhase("saving");
    setAttempted(true);
    if (discoverRepositories) lastSubmission.current = new Set(selection);
    if (inline) {
      for (const repo of visible)
        if (selection.includes(repo.id)) requested.current.set(repo.id, repo);
    } else if (!discoverRepositories) {
      setSelected(new Set());
    }
    const requestSequence = discoverRepositories ? enableSequence : sequence;
    const request = ++requestSequence.current;
    try {
      const response = await securityClient.request({
        operation: "security_review_enable",
        requestBody: { repositories: selection },
      });
      if (request !== requestSequence.current) return;
      const next = recordResults(selection, response, true);
      if (inline) confirmRequested(next);
      if (onSuccess && selection.every((id) => next[id] === "enabled")) {
        onSuccess(selection.length);
        return;
      }
      // An OK response without the requested setting is still an uncertain result.
      for (const id of selection)
        if (next[id] === "ready") next[id] = "unavailable";
      setStatuses((previous) => ({ ...previous, ...next }));
    } catch (cause) {
      if (request !== requestSequence.current) return;
      const status =
        cause instanceof DefenseFactoryRequestError ? cause.status : undefined;
      setError(status === 401 || status === 403 ? "permission" : "unknown");
      setStatuses((previous) => ({
        ...previous,
        ...Object.fromEntries(
          selection.map((id) => [id, "unavailable" as const]),
        ),
      }));
    } finally {
      saving.current = false;
      onUpdated?.();
      onBusyChange?.(false);
      if (request === requestSequence.current) {
        if (discoverRepositories) setSelected(new Set());
        setPhase("ready");
      }
    }
  }

  const selectAll = (
    <Checkbox
      className={
        pickerLayout
          ? "min-w-0 items-center [&>[role=checkbox]]:top-0"
          : undefined
      }
      labelClassName={pickerLayout ? "min-w-0 text-inherit" : undefined}
      disabled={busy || !eligible.length}
      checked={
        pickerLayout
          ? checked
          : eligible.length > 0 && selection.length === eligible.length
      }
      onCheckedChange={(checked) => {
        if (keepSelection) {
          for (const repo of eligible) {
            if (checked) selectedRows.current.set(repo.id, repo);
            else selectedRows.current.delete(repo.id);
          }
        }
        setSelected((previous) =>
          toggleMatchingReviews(previous, eligible, checked === true),
        );
      }}
      label={
        <>
          {pickerLayout && (
            <span aria-hidden>
              <FormattedMessage
                id="defenseFactory.repositories.add.reviewRepository"
                defaultMessage="Repository"
                description="Repository column heading."
              />
            </span>
          )}
          <span className={pickerLayout ? "sr-only" : undefined}>
            {pickerLayout ? (
              <FormattedMessage
                id="defenseFactory.repositories.add.reviewSelectMatching"
                defaultMessage="Select all matching eligible repositories"
                description="Toggle only eligible repositories matching the current search."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.securityReview.bulk.selectAll"
                defaultMessage="Select eligible repositories on this page"
                description="Select all repositories eligible for bulk Security Review on the current page of at most 100."
              />
            )}
          </span>
        </>
      }
    />
  );
  const canPageRepositories = !isMember && error !== "permission";
  const showCheckStatus =
    !pickerLayout && !isMember && (!inline || error || attempted);
  const checkStatus = (
    <Button
      color="outlineSurface"
      disabled={busy || !visible.length}
      onClick={() => void check()}
    >
      <FormattedMessage
        id="defenseFactory.securityReview.bulk.checkAgain"
        defaultMessage="Check status"
        description="Refresh repository settings and eligibility before selecting failed or uncertain Security Review updates for retry."
      />
    </Button>
  );
  return (
    <>
      <Body
        className={
          pickerLayout
            ? "df-add-review-body flex min-h-0 flex-1! flex-col overflow-hidden! px-6 pt-4 pb-4"
            : inline
              ? "df-first-use-review-body"
              : undefined
        }
      >
        <div
          className={
            pickerLayout
              ? "flex min-h-0 flex-1 flex-col gap-2.5 text-[14px] leading-5 tracking-[-0.15px] [&>*]:shrink-0"
              : "flex flex-col gap-4 text-[14px]"
          }
        >
          {inline ? (
            <fieldset disabled={phase === "saving"} className="min-w-0">
              {inline.search(selection.length)}
            </fieldset>
          ) : (
            !pickerLayout && (
              <p className="text-secondary">
                <FormattedMessage
                  id="defenseFactory.securityReview.bulk.description"
                  defaultMessage="Automatically review pull requests from workspace members. Choose from the repositories currently loaded in your list, up to 100 at a time. Existing review settings and workspace billing apply."
                  description="Explains the scope, loaded-list source, batch limit and billing implications of bulk Security Review enablement."
                />
              </p>
            )
          )}
          {pickerLayout && (
            <fieldset disabled={phase === "saving"} className="min-w-0">
              <WorkbenchSearchInput
                className="w-full"
                inputClassName="min-h-9! rounded-full!"
                id="review-repository-search"
                searchQuery={search}
                onSearchQueryChange={(value) => {
                  setAttempted(false);
                  setSearch(value);
                }}
                label={searchLabel}
                placeholder={searchLabel}
              />
            </fieldset>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-surface-secondary p-3">
              {error === "permission" ? (
                <FormattedMessage {...securityReviewSetupPermissionMessage} />
              ) : pickerLayout ? (
                error === "unknown" ? (
                  <FormattedMessage
                    id="defenseFactory.repositories.setupPRReviews.unknown"
                    defaultMessage="We couldn’t confirm which repositories were updated. Reopen this drawer to try again."
                    description="Explains how to recover when a PR review update may have been applied."
                  />
                ) : (
                  <>
                    <FormattedMessage
                      id="defenseFactory.repositories.setupPRReviews.statusError"
                      defaultMessage="Couldn’t load PR review settings."
                      description="Error when repository eligibility could not be checked."
                    />{" "}
                    <Button color="ghostSecondary" onClick={() => void check()}>
                      <FormattedMessage
                        id="defenseFactory.repositories.setupPRReviews.retryStatus"
                        defaultMessage="Try again"
                        description="Retry checking repository eligibility for PR review setup."
                      />
                    </Button>
                  </>
                )
              ) : error === "unknown" ? (
                <FormattedMessage
                  id="defenseFactory.securityReview.bulk.unknown"
                  defaultMessage="The update could not be confirmed. Some repositories may have been enabled. Check status before trying again."
                  description="Explains an uncertain bulk mutation outcome without assuming updates failed."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.securityReview.bulk.error"
                  defaultMessage="Security Review settings are unavailable. Try checking again."
                  description="Bulk Security Review status could not be loaded, including unavailable rollouts."
                />
              )}
            </p>
          )}
          {!pickerLayout && phase === "checking" && (
            <p role="status">
              <FormattedMessage
                id="defenseFactory.securityReview.bulk.checking"
                defaultMessage="Checking repository access and settings…"
                description="Loading status while checking bulk Security Review eligibility."
              />
            </p>
          )}
          {phase === "saving" && (
            <p role="status">
              <FormattedMessage
                id="defenseFactory.securityReview.bulk.saving"
                defaultMessage="Enabling Security Review…"
                description="Progress message while a bulk Security Review update is in flight."
              />
            </p>
          )}
          {inline && requested.current.size > 0 && phase === "ready" && (
            <p role="status">
              <FormattedMessage
                id="security.onboarding.prReviewProgress"
                defaultMessage="PR reviews enabled for {confirmed, number} of {total, plural, one {# selected repository} other {# selected repositories}}."
                description="Counts requested repositories whose review settings have been confirmed."
                values={{
                  confirmed: confirmedRequests.current.size,
                  total: requested.current.size,
                }}
              />
            </p>
          )}
          {pickerLayout && attempted && !error && !busy && (
            <p role="alert">
              <FormattedMessage
                id="defenseFactory.repositories.setupPRReviews.incomplete"
                defaultMessage="Couldn’t enable PR reviews for every selected repository. Reopen this drawer to try again."
                description="Some selected repositories could not be confirmed enabled."
              />
            </p>
          )}
          {!pickerLayout && !inline && attempted && phase === "ready" && (
            <p role="status">
              <FormattedMessage
                id="defenseFactory.securityReview.bulk.confirmed"
                defaultMessage="Security Review is confirmed enabled for {count, plural, one {# repository} other {# repositories}} on this page. Check status to retry unresolved repositories."
                description="Result summary counts repositories confirmed enabled, including those already enabled, after a bulk update."
                values={{ count: confirmed }}
              />
            </p>
          )}
          {!pickerLayout && !visible.length && !inline?.pending && (
            <p>
              <FormattedMessage
                id="defenseFactory.securityReview.bulk.empty"
                defaultMessage="No repositories in the current list. Adjust your filters or load more repositories first."
                description="Empty state for bulk Security Review when no repositories are loaded in the filtered list."
              />
            </p>
          )}
          {loadingPage && (
            <div className="grid min-h-0 flex-1 place-items-center rounded-[12px] border border-default">
              <WorkbenchLoading>
                <LoadingIndicator className="size-5 text-secondary" />
              </WorkbenchLoading>
            </div>
          )}
          {showRepositories && (
            <>
              {!inline && !pickerLayout && selectAll}
              <ul
                className={
                  pickerLayout
                    ? "min-h-0 flex-1 overflow-y-auto rounded-[12px] border border-default"
                    : inline
                      ? "df-first-use-review-list"
                      : "max-h-80 divide-y divide-token-border-light overflow-y-auto"
                }
                aria-busy={busy}
              >
                {pickerLayout && (
                  <li className="df-add-review-heading sticky top-0 z-1 grid min-h-10.5 grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 bg-surface px-3 py-2 text-[12px] leading-4 text-secondary max-[480px]:gap-2">
                    {selectAll}
                    <span>
                      <FormattedMessage
                        id="defenseFactory.repositories.setupPRReviews.owner"
                        defaultMessage="Owner"
                        description="Column label for the GitHub organization or user that owns the repository."
                      />
                    </span>
                    <span>
                      <FormattedMessage
                        id="defenseFactory.repositories.setupPRReviews.status"
                        defaultMessage="Status"
                        description="Column label for repository eligibility to enable PR reviews."
                      />
                    </span>
                  </li>
                )}
                {matchingRows.map((repo) => {
                  const status = statuses[repo.id];
                  return (
                    <li
                      key={repo.id}
                      className={
                        pickerLayout
                          ? "grid min-h-10.5 grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 border-t border-default px-3 py-1 wrap-anywhere max-[480px]:gap-2"
                          : inline
                            ? "df-first-use-review-row"
                            : "flex flex-col items-start justify-between gap-1 py-3 sm:flex-row sm:items-center sm:gap-4"
                      }
                    >
                      <Checkbox
                        className={
                          pickerLayout
                            ? "min-w-0 items-center [&>[role=checkbox]]:top-0"
                            : undefined
                        }
                        labelClassName={
                          pickerLayout ? "min-w-0 text-inherit" : undefined
                        }
                        checked={selected.has(repo.id)}
                        disabled={busy || statuses[repo.id] !== "ready"}
                        onCheckedChange={(checked) => {
                          if (keepSelection) {
                            if (checked)
                              selectedRows.current.set(repo.id, repo);
                            else {
                              // Only a verified, still-eligible row can be deselected.
                              requested.current.delete(repo.id);
                              selectedRows.current.delete(repo.id);
                            }
                          }
                          setSelected((previous) => {
                            const next = new Set(previous);
                            if (checked) next.add(repo.id);
                            else next.delete(repo.id);
                            return next;
                          });
                        }}
                        aria-label={
                          inline || pickerLayout ? repo.name : undefined
                        }
                        label={
                          inline ? (
                            <span className="df-first-use-review-option">
                              <WorkbenchIcon name="folder" />
                              <span>
                                <strong>{repo.name.split("/").at(-1)}</strong>
                                {repo.name.includes("/") && (
                                  <small>
                                    {repo.name.slice(
                                      0,
                                      repo.name.lastIndexOf("/"),
                                    )}
                                  </small>
                                )}
                              </span>
                            </span>
                          ) : (
                            <span className="flex min-w-0 items-center gap-2">
                              {pickerLayout && (
                                <span className="flex size-4 shrink-0 items-center justify-center [&>svg]:size-4!">
                                  <WorkbenchIcon
                                    name={
                                      repo.id.startsWith("github-")
                                        ? "github"
                                        : "folder"
                                    }
                                  />
                                </span>
                              )}
                              <span className="min-w-0 break-words">
                                {pickerLayout
                                  ? repo.name.split("/").slice(1).join("/") ||
                                    repo.name
                                  : repo.name}
                              </span>
                            </span>
                          )
                        }
                      />
                      {pickerLayout ? (
                        <>
                          <span className="text-[12px] leading-4 text-secondary">
                            {repo.name.split("/")[0]}
                          </span>
                          <span className="text-[12px] leading-4 text-secondary">
                            {status === "ready" ? (
                              <FormattedMessage
                                id="defenseFactory.repositories.setupPRReviews.available"
                                defaultMessage="Available"
                                description="Repository can be selected for automatic PR review setup."
                              />
                            ) : (
                              status && (
                                <Tooltip
                                  content={
                                    <FormattedMessage
                                      {...statusMessages[status]}
                                    />
                                  }
                                >
                                  <span
                                    tabIndex={0}
                                    className="cursor-help underline decoration-dotted underline-offset-2"
                                  >
                                    <FormattedMessage
                                      id="defenseFactory.repositories.setupPRReviews.unavailable"
                                      defaultMessage="Unavailable"
                                      description="Repository cannot be selected for automatic PR review setup. The tooltip explains why."
                                    />
                                  </span>
                                </Tooltip>
                              )
                            )}
                          </span>
                        </>
                      ) : (
                        <span className="pl-7 text-xs text-secondary sm:max-w-[45%] sm:shrink-0 sm:pl-0 sm:text-right">
                          {status && (!inline || status !== "ready")
                            ? intl.formatMessage(statusMessages[status])
                            : ""}
                        </span>
                      )}
                    </li>
                  );
                })}
                {pickerLayout &&
                  !matchingRows.length &&
                  !discovering &&
                  !busy && (
                    <li
                      className="px-3 py-5 text-center text-[14px] leading-5 text-secondary"
                      role="status"
                    >
                      {discoverRepositories && !search.trim() ? (
                        <FormattedMessage
                          id="defenseFactory.repositories.setupPRReviews.noRemaining"
                          defaultMessage="No repositories need PR review setup on this page."
                          description="Every repository on the current page already has pull request reviews enabled."
                        />
                      ) : (
                        <FormattedMessage
                          id="defenseFactory.repositories.add.noReviewMatches"
                          defaultMessage="No repositories match your search."
                          description="Review setup search has no matches."
                        />
                      )}
                    </li>
                  )}
              </ul>
            </>
          )}
          {discoverRepositories && !discovering && catalog.error && (
            <div role="alert">
              <FormattedMessage
                id="security.onboarding.prReviewCatalogFailure"
                defaultMessage="Some repositories could not be loaded."
                description="Repository discovery failed or returned partial results."
              />{" "}
              <Button
                color="ghostSecondary"
                onClick={() => {
                  if (isFetchNextPageError) {
                    void fetchNextPage({ cancelRefetch: false });
                  } else {
                    void catalog.refetch({ cancelRefetch: false });
                  }
                }}
              >
                <FormattedMessage
                  id="security.onboarding.prReviewRetry"
                  defaultMessage="Try again"
                  description="Retry repository discovery for PR setup."
                />
              </Button>
            </div>
          )}
          {inline?.catalogFeedback && (
            <fieldset disabled={phase === "saving"} className="min-w-0">
              {inline.catalogFeedback}
            </fieldset>
          )}
          {canPageRepositories && !pickerLayout && pages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <Button
                color="ghostSecondary"
                disabled={busy || shownPage === 0}
                onClick={() => {
                  setAttempted(false);
                  setPage(shownPage - 1);
                }}
              >
                <FormattedMessage
                  id="defenseFactory.securityReview.bulk.previous"
                  defaultMessage="Previous"
                  description="Show the previous page of repositories in bulk Security Review setup."
                />
              </Button>
              <span>
                <FormattedMessage
                  id="defenseFactory.securityReview.bulk.page"
                  defaultMessage="Page {page} of {pages}"
                  description="Current page of repositories, with at most 100 per bulk Security Review page."
                  values={{
                    page: shownPage + 1,
                    pages,
                  }}
                />
              </span>
              <Button
                color="ghostSecondary"
                disabled={busy || shownPage + 1 === pages}
                onClick={() => {
                  setAttempted(false);
                  setPage(shownPage + 1);
                }}
              >
                <FormattedMessage
                  id="defenseFactory.securityReview.bulk.next"
                  defaultMessage="Next"
                  description="Show the next page of repositories in bulk Security Review setup."
                />
              </Button>
            </div>
          )}
          {pickerLayout && (
            <div className="flex min-h-5 items-center justify-between gap-3">
              <span
                role="status"
                aria-atomic="true"
                className="min-w-0 text-start text-[13px] text-secondary"
              >
                {selection.length > 0 && (
                  <FormattedMessage
                    id="defenseFactory.repositories.add.reviewSubmissionCount"
                    defaultMessage="{count, plural, one {# repository selected} other {# repositories selected}}{hidden, plural, =0 {} other { · # hidden by search}}"
                    description="Exact number selected for PR review setup and how many are outside the current search."
                    values={{ count: selection.length, hidden }}
                  />
                )}
              </span>
              {canPageRepositories && (pages > 1 || hasNextPage) && (
                <div className="shrink-0">
                  <WorkbenchPagination
                    busy={busy}
                    canGoPrevious={shownPage > 0}
                    canGoNext={
                      shownPage + 1 < pages ||
                      (capacity > 0 && hasNextPage && !isFetchNextPageError)
                    }
                    previousLabel={intl.formatMessage({
                      id: "defenseFactory.repositories.setupPRReviews.previousPage",
                      defaultMessage: "Previous repository page",
                      description:
                        "Go to the previous page of repositories in PR review setup.",
                    })}
                    nextLabel={intl.formatMessage({
                      id: "defenseFactory.repositories.setupPRReviews.nextPage",
                      defaultMessage: "Next repository page",
                      description:
                        "Go to the next page of repositories in PR review setup.",
                    })}
                    onPrevious={() => {
                      setAttempted(false);
                      setPage(shownPage - 1);
                    }}
                    onNext={() => {
                      setAttempted(false);
                      setPage(shownPage + 1);
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </Body>
      <Footer
        className={
          pickerLayout
            ? "df-add-review-footer shrink-0 flex-wrap gap-3 border-t border-default px-6 pt-4 pb-6 [&>button]:h-auto! [&>button]:min-h-9! [&>button]:max-w-full [&>button]:px-4 [&>button]:py-2 [&>button]:whitespace-normal [&>button:first-child]:text-secondary"
            : inline
              ? "df-first-use-review-footer"
              : "flex-wrap"
        }
      >
        <Button
          color={inline || pickerLayout ? "outlineSurface" : "ghostSecondary"}
          radius={pickerLayout ? "full" : "default"}
          disabled={phase === "saving"}
          onClick={onClose}
        >
          {inline ? (
            <FormattedMessage
              id="security.onboarding.prReviewBack"
              defaultMessage="Back"
              description="Return to the Welcome use cases."
            />
          ) : pickerLayout ? (
            <FormattedMessage
              id="defenseFactory.repositories.add.cancel"
              defaultMessage="Cancel"
              description="Close without changing coverage."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.securityReview.bulk.close"
              defaultMessage="Close"
              description="Close bulk Security Review setup."
            />
          )}
        </Button>
        {!pickerLayout && showCheckStatus && checkStatus}
        <Button
          color="primary"
          radius={pickerLayout ? "full" : "default"}
          disabled={
            busy ||
            discovering ||
            inline?.pending ||
            !!error ||
            !selection.length
          }
          onClick={() => void enable()}
        >
          {pickerLayout ? (
            <FormattedMessage
              id="defenseFactory.repositories.setupPRReviews.submit"
              defaultMessage="Set up PR Reviews"
              description="Set up automatic pull request reviews for the selected repositories."
            />
          ) : inline || discoverRepositories ? (
            <FormattedMessage
              id="security.onboarding.prReviewEnable"
              defaultMessage="Enable PR reviews"
              description="Enable automatic pull request reviews on the selected repositories."
            />
          ) : (
            (enableLabel ?? (
              <FormattedMessage
                id="defenseFactory.securityReview.bulk.enable"
                defaultMessage="Enable for {count, plural, one {# repository} other {# repositories}}"
                description="Submit the selected eligible repositories for bulk Security Review enablement."
                values={{ count: selection.length }}
              />
            ))
          )}
        </Button>
      </Footer>
    </>
  );
}
