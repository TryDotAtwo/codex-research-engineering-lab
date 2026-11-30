import {
  scannerOccurrenceLabels,
  ScannerOccurrenceRow,
} from "./scanner-occurrence-row";
import { ConnectedScannerConfirmation } from "./connected-scanner-confirmation";
import { WizViewImport, reconcileWizSelection } from "./wiz-view-import";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import { Checkbox } from "@oai/ds/ui/checkbox";
import { ReportPublicationControl } from "./report-publication-control";
import { ScannerCanSubmit, useScannerAccessBlock } from "./scanner-read-policy";
import {
  useIsFetching,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useContext, useEffect, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import {
  DefenseFactoryRequestError,
  getImportUploads,
  readSnapshotFindings,
  type ScannerSnapshot,
  readScannerImportCapabilities,
  submitScannerSelection,
} from "./client";
import {
  ScannerAssessmentTargets,
  type SelectedScannerFinding,
} from "./scanner-assessment-targets";
import {
  ScannerIntakeReview,
  type ReviewedAction,
} from "./scanner-intake-review";
import { ReportAssessmentChoice } from "./report-assessment-choice";
import { storageKey } from "./pending-import-request";
import type { PrivateImportIdentity } from "./private-import-scope";
import {
  maxNativeWizFindingCheckouts,
  maxScannerSelection,
  parseStoredScannerRequest,
  type ScannerSelectionRequest,
} from "./scanner-selection-request";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";

export function ScannerProjectReadError({ error }: { error: unknown }) {
  return (
    <p role="status">
      {error instanceof DefenseFactoryRequestError &&
      error.status === 409 &&
      error.code === "project_selection_changed" ? (
        <FormattedMessage
          id="defenseFactory.scanner.projectChanged"
          defaultMessage="The selected project changed. Select the project again to read its current findings."
        />
      ) : (
        <FormattedMessage
          id="defenseFactory.scanner.projectNotVerified"
          defaultMessage="Couldn’t verify access to the selected project."
        />
      )}
    </p>
  );
}
export function ConnectedImportUnavailable({
  reason,
  name,
}: {
  reason?: string;
  name: string;
}) {
  return (
    <p role="status">
      {reason === "grant_attestation_unavailable" ? (
        <FormattedMessage
          id="defenseFactory.scanner.grantUnavailable"
          defaultMessage="This installation can’t verify the {name} connection for private imports. Export a report from {name} to import the findings from a file."
          values={{ name }}
        />
      ) : (
        <FormattedMessage
          id="defenseFactory.scanner.admissionUnavailable"
          defaultMessage="Private import from a connected {name} account is unavailable here. Export a report from {name} to import the findings from a file."
          values={{ name }}
        />
      )}
    </p>
  );
}

async function readAdmission({ provider, link_id }: ScannerSnapshot) {
  const host = await getImportUploads();
  if (!host) return null;
  try {
    const context = await host.getContext();
    const canCreate =
      context.can_upload &&
      context.can_create_import_jobs &&
      context.nativeJobVersion === 1 &&
      context.formats.includes(
        (
          {
            wiz: "wiz.vulnerability_json.v1",
            snyk: "security.findings.v1",
            endor: "endor.findings_json.v1",
          } as const
        )[provider],
      );
    const capabilities = await readScannerImportCapabilities(
      provider,
      link_id,
      context.context_version,
    );
    return {
      canBrowse: capabilities.can_browse,
      canSubmit:
        canCreate && capabilities.can_browse && capabilities.can_submit,
      context,
      canAssess:
        canCreate &&
        context.can_assess_after_import === true &&
        capabilities.can_assess_after_import,
    };
  } finally {
    await host.cancel().catch(() => {});
  }
}

function scannerSelectionKey({
  provider,
  link_id,
  project_id,
  wiz_filters,
}: Pick<
  ScannerSelectionRequest,
  "provider" | "link_id" | "project_id" | "wiz_filters"
>) {
  const parts = [provider, link_id, project_id];
  if (!wiz_filters) return JSON.stringify(parts);
  return JSON.stringify([
    ...parts,
    wiz_filters.repository?.tenant_id,
    wiz_filters.repository?.repository_id,
    wiz_filters.severity,
    wiz_filters.has_fix,
    wiz_filters.vulnerability_external_id,
  ]);
}

function restoreRequest(key: string, target: ScannerSnapshot) {
  try {
    const raw = sessionStorage.getItem(key);
    if (raw === null) return null;
    const saved = parseStoredScannerRequest(JSON.parse(raw));
    return saved && scannerSelectionKey(saved) === scannerSelectionKey(target)
      ? saved
      : undefined;
  } catch {
    return undefined;
  }
}

function focusImportStatus(element: HTMLElement | null) {
  if (element && document.activeElement === document.body) {
    element.focus({ preventScroll: true });
  }
}

type ScannerFindingPickerProps = {
  checkingProjectAccess?: boolean;
  scope: PrivateImportIdentity;
  target: ScannerSnapshot;
  projectName: string;
};

type WizRefreshDraft = {
  contextVersion: string;
  findings: ReadonlyMap<string, SelectedScannerFinding>;
};

export function ScannerFindingPicker(props: ScannerFindingPickerProps) {
  const scopeKey = storageKey(props.scope) + scannerSelectionKey(props.target);
  const [refresh, setRefresh] = useState<{
    scopeKey: string;
    attempt: number;
    draft?: WizRefreshDraft;
  }>();
  const active = refresh?.scopeKey === scopeKey ? refresh : undefined;
  useEffect(() => {
    setRefresh((previous) =>
      previous?.scopeKey === scopeKey ? previous : undefined,
    );
  }, [scopeKey]);
  const attempt = active?.attempt ?? 0;
  return (
    <ScopedScannerFindingPicker
      key={JSON.stringify([scopeKey, attempt])}
      previewAttempt={attempt}
      refreshDraft={active?.draft}
      onRefreshPreview={(draft) =>
        setRefresh({ scopeKey, attempt: attempt + 1, draft })
      }
      {...props}
    />
  );
}

function ScopedScannerFindingPicker({
  checkingProjectAccess = false,
  scope,
  target,
  projectName,
  previewAttempt,
  refreshDraft,
  onRefreshPreview,
}: ScannerFindingPickerProps & {
  previewAttempt: number;
  refreshDraft?: WizRefreshDraft;
  onRefreshPreview: (draft?: WizRefreshDraft) => void;
}) {
  const intl = useIntl();
  const key =
    storageKey(scope) + ":scanner-product:" + scannerSelectionKey(target);
  const queries = useQueryClient();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(() => restoreRequest(key, target));
  function restoredFindings(
    request: ScannerSelectionRequest | null | undefined,
  ) {
    const choices = new Map(Object.entries(request?.target_choices ?? {}));
    return new Map<string, SelectedScannerFinding>(
      request?.occurrence_ids.map((id, index) => {
        const target = choices.get(id);
        const name = intl.formatMessage(
          {
            id: "defenseFactory.scanner.savedFinding",
            defaultMessage: "Saved finding {number}",
          },
          { number: index + 1 },
        );
        return [
          id,
          {
            name,
            choice: target && {
              target,
              repositoryName: intl.formatMessage({
                id: "defenseFactory.scanner.savedRepository",
                defaultMessage: "Previously selected repository",
              }),
            },
          },
        ];
      }),
    );
  }
  const [selected, setSelected] = useState(() => restoredFindings(pending));
  const [cursors, setCursors] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [assessmentContext, setAssessmentContext] = useState<string>();
  const [editingTarget, setEditingTarget] = useState<string>();
  const [reviewing, setReviewing] = useState(false);
  const [showWizCheckouts, setShowWizCheckouts] = useState(false);
  const reviewHeading = useRef<HTMLParagraphElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const previousReview = useRef(false);
  useEffect(() => {
    if (reviewing) reviewHeading.current?.focus();
    else if (previousReview.current) reviewButton.current?.focus();
    previousReview.current = reviewing;
  }, [reviewing]);
  const [storageError, setStorageError] = useState(false);
  const after = cursors.at(-1);
  const discoveryAllowsSubmit =
    useContext(ScannerCanSubmit) ?? target.provider === "endor";
  const admission = useQuery({
    enabled: true,
    queryKey: ["scanner-import-context", scope, target, discoveryAllowsSubmit],
    queryFn: () => readAdmission(target),
    refetchOnMount: "always",
    staleTime: 0,
    retry: false,
    gcTime: 0,
  });
  const wizAccountsFetching = useIsFetching({
    queryKey: ["wiz-import-accounts", scope],
    exact: true,
  });
  const checkingAccess =
    checkingProjectAccess ||
    admission.isFetching ||
    (target.provider === "wiz" && wizAccountsFetching > 0);
  const [correctedToken, setCorrectedToken] = useState<string>();
  const admissionConfirmed =
    admission.isFetchedAfterMount &&
    !admission.isError &&
    (target.provider === "wiz" || !admission.isFetching);
  const canBrowse = admissionConfirmed && admission.data?.canBrowse === true;
  const first = useQuery({
    queryKey: [
      "scanner-preview",
      scope,
      target,
      correctedToken,
      previewAttempt,
    ],
    queryFn: () => readSnapshotFindings(target, undefined, correctedToken),
    enabled: canBrowse && !checkingAccess && pending === null,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const token = first.data?.selection_token;
  const nativeWizReview =
    target.provider === "wiz" &&
    admission.data?.context.nativeScannerAssessmentReviewVersion === 1 &&
    !!token;
  const continuation = useQuery({
    queryKey: ["scanner-preview-page", scope, target, token, after],
    queryFn: () => readSnapshotFindings(target, after, token),
    enabled:
      canBrowse && !checkingAccess && pending === null && !!token && !!after,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const page = after ? continuation : first;
  const canSubmit =
    discoveryAllowsSubmit &&
    admissionConfirmed &&
    admission.data?.canSubmit === true;
  const canAssess = canSubmit && admission.data?.canAssess === true;
  const [draft, setDraft] = useState(refreshDraft);
  const [refreshCounts, setRefreshCounts] = useState<{
    retained: number;
    removed: number;
  }>();
  const contextVersion = admission.data?.context.context_version;
  const supportsNativeReview =
    admission.data?.context.nativeScannerAssessmentReviewVersion === 1;
  useEffect(() => {
    if (!draft || !admission.isFetchedAfterMount || admission.isFetching)
      return;
    if (
      !canSubmit ||
      !supportsNativeReview ||
      contextVersion !== draft.contextVersion ||
      pending !== null
    ) {
      setDraft(undefined);
      return;
    }
    if (!first.data || first.isFetching || first.isError) return;
    setDraft(undefined);
    if (!first.data.wiz_view) return;
    const retained = reconcileWizSelection(
      draft.findings,
      first.data.wiz_view,
      first.data.findings,
    );
    setSelected(retained);
    setRefreshCounts({
      retained: retained.size,
      removed: draft.findings.size - retained.size,
    });
  }, [
    draft,
    admission.isFetchedAfterMount,
    admission.isFetching,
    canSubmit,
    contextVersion,
    supportsNativeReview,
    pending,
    first.data,
    first.isFetching,
    first.isError,
  ]);

  const assessAfterImport = pending
    ? pending.assess_after_import === true
    : !nativeWizReview && assessmentContext !== undefined;
  function clearAssessment() {
    setAssessmentContext(undefined);
    setEditingTarget(undefined);
    setSelected(
      (previous) =>
        new Map(Array.from(previous, ([id, { name }]) => [id, { name }])),
    );
  }
  const assessmentChanged =
    !pending &&
    assessAfterImport &&
    (!canAssess ||
      admission.data?.context.context_version !== assessmentContext);
  function forget(request: ScannerSelectionRequest) {
    if (restoreRequest(key, target)?.request_id === request.request_id)
      sessionStorage.removeItem(key);
  }
  const [waitUntil, setWaitUntil] = useState(() => {
    try {
      return Number(sessionStorage.getItem(key + ":check-after")) || 0;
    } catch {
      return 0;
    }
  });
  useEffect(() => {
    if (!waitUntil) return;
    const timer = window.setTimeout(
      () => setWaitUntil(0),
      Math.max(0, waitUntil - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [waitUntil]);
  const submit = useMutation({
    mutationFn: ({
      request,
      recover,
    }: {
      request: ScannerSelectionRequest;
      recover: boolean;
    }) => submitScannerSelection(request, recover),
    retry: false,
    onSettled: () => {
      inFlight.current = false;
    },
    onSuccess: (result, { request }) => {
      try {
        if (restoreRequest(key, target)?.request_id !== request.request_id)
          return;
        if (result.status === "pending") {
          const deadline = Date.now() + result.retryAfterMs;
          setWaitUntil(deadline);
          sessionStorage.setItem(key + ":check-after", String(deadline));
        } else {
          forget(request);
          sessionStorage.removeItem(key + ":check-after");
        }
      } catch {
        setStorageError(true);
      }
    },
  });
  const errorStatus =
    submit.error instanceof DefenseFactoryRequestError
      ? submit.error.status
      : undefined;
  const refused = [401, 403, 404, 409, 412, 413, 422].includes(
    errorStatus ?? 0,
  );
  function start(reviewed?: ReviewedAction) {
    if (
      inFlight.current ||
      submit.isPending ||
      submit.data?.status === "accepted" ||
      (!!pending && waitUntil > Date.now()) ||
      refused ||
      !canSubmit ||
      checkingAccess ||
      assessmentChanged ||
      editingTarget !== undefined ||
      !admission.data ||
      (assessAfterImport &&
        !canAssess &&
        !(
          pending?.assessment_version &&
          admission.data.context.nativeScannerAssessmentReviewVersion === 1
        )) ||
      !selected.size ||
      (!pending && (!token || !page.data || page.isError || page.isFetching))
    )
      return;
    const saved = restoreRequest(key, target);
    if (
      saved === undefined ||
      (saved && saved.request_id !== pending?.request_id)
    ) {
      setPending(saved);
      setSelected(restoredFindings(saved));
      return;
    }
    const choices = Array.from(selected).flatMap(([id, row]) =>
      assessAfterImport && row.choice ? [[id, row.choice.target] as const] : [],
    );
    const request: ScannerSelectionRequest = pending ?? {
      ...target,
      operation: "submit",
      selection_token: token!,
      occurrence_ids: [...selected.keys()],
      request_id: reviewed?.request_id ?? crypto.randomUUID(),
      context_version: admission.data.context.context_version,
      assess_after_import: reviewed
        ? !!reviewed.assessment_version
        : assessAfterImport,
      ...reviewed,
      ...(choices.length && { target_choices: Object.fromEntries(choices) }),
    };
    if (request.context_version !== admission.data.context.context_version)
      return;
    try {
      if (!pending) {
        sessionStorage.removeItem(key + ":check-after");
        sessionStorage.setItem(key, JSON.stringify(request));
      }
    } catch {
      setStorageError(true);
      return;
    }
    setStorageError(false);
    setPending(request);
    inFlight.current = true;
    submit.mutate({ request, recover: !!pending });
  }
  if (useScannerAccessBlock(admission.error, page.error, submit.error))
    return null;
  if (pending && submit.isPending)
    return (
      <div
        data-scanner-review
        ref={focusImportStatus}
        tabIndex={0}
        role="status"
        className="flex items-center gap-2 text-sm text-secondary"
      >
        <LoadingIndicator aria-hidden="true" className="size-4 shrink-0" />
        <FormattedMessage
          id="defenseFactory.scanner.submittingSelection"
          defaultMessage="Submitting {count, plural, one {# finding} other {# findings}}…"
          values={{ count: pending.occurrence_ids.length }}
        />
      </div>
    );
  if (submit.data?.status === "accepted")
    return (
      <div data-scanner-review className="flex flex-col items-start gap-4">
        <p ref={focusImportStatus} tabIndex={-1} role="status">
          {submit.variables?.request.assessment_version ? (
            <FormattedMessage
              id="defenseFactory.scanner.reviewedAssessmentRequested"
              defaultMessage="Private assessment requested for verified findings. Open the import run to see each result."
            />
          ) : submit.variables?.request.assess_after_import ? (
            <FormattedMessage
              id="defenseFactory.scanner.assessmentRequested"
              defaultMessage="Private assessment requested. {count, plural, =0 {You chose targets for all selected findings.} one {One finding still needs a target.} other {# findings still need targets.}}"
              values={{
                count:
                  submit.variables.request.occurrence_ids.length -
                  Object.keys(submit.variables.request.target_choices ?? {})
                    .length,
              }}
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.scanner.savedOnly"
              defaultMessage="Saved privately without requesting assessment."
            />
          )}
        </p>
        {!admission.isFetching &&
          !admission.isError &&
          admission.data &&
          admission.data.context.context_version ===
            submit.variables?.request.context_version && (
            <ReportPublicationControl
              key={submit.data.import_id}
              jobId={submit.data.import_id}
              context={admission.data.context}
              scope={scope}
            />
          )}
        <WorkbenchLink
          to={"/imports/activity/" + submit.data.import_id}
          state={{ importOrigin: "settings" }}
        >
          <FormattedMessage
            id="defenseFactory.wiz.viewRun"
            defaultMessage="View private import run"
          />
        </WorkbenchLink>
      </div>
    );
  if (
    admission.isPending ||
    (admission.isFetching && !admission.isFetchedAfterMount) ||
    (canBrowse && pending === null && page.isPending)
  )
    return (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.scanner.loadingFindings"
          defaultMessage="Loading findings…"
        />
      </p>
    );
  const projectError = pending ? submit.error : page.error;
  if (
    target.provider === "wiz" &&
    projectError instanceof DefenseFactoryRequestError &&
    projectError.status === 413 &&
    (projectError.code === "project_too_large" ||
      (!pending && projectError.code === "request_too_large"))
  )
    return (
      <div role="status">
        {target.wiz_filters?.repository ? (
          <FormattedMessage
            id="defenseFactory.wiz.repositoryLimit"
            defaultMessage="This Wiz view is too large to preview. Narrow it by severity, fix availability or CVE. Previews are limited to 5,000 findings or 32 MiB, whichever comes first."
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.wiz.projectLimit"
            defaultMessage="This Wiz project is too large to preview. Narrow it by severity, fix availability or CVE. Previews are limited to 5,000 findings or 32 MiB, whichever comes first."
          />
        )}
      </div>
    );
  function wizCheckoutEditor(allMissing: boolean) {
    return (
      <div>
        <WorkbenchButton
          color={allMissing ? "secondary" : "ghostSecondary"}
          aria-expanded={showWizCheckouts}
          onClick={() => {
            setShowWizCheckouts(!showWizCheckouts);
            setEditingTarget(undefined);
          }}
        >
          {allMissing ? (
            <FormattedMessage
              id="defenseFactory.wiz.chooseAssessmentRepository"
              defaultMessage="Choose repository and commit"
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.wiz.editCheckouts"
              defaultMessage="Edit individual repositories and commits"
            />
          )}
        </WorkbenchButton>
        {showWizCheckouts && targetEditor()}
      </div>
    );
  }
  function targetEditor(rejected?: ScannerSelectionRequest) {
    return (
      <ScannerAssessmentTargets
        assignmentLimit={
          nativeWizReview && !rejected
            ? maxNativeWizFindingCheckouts
            : undefined
        }
        exactCommit={
          target.provider === "wiz" &&
          admission.data?.context.nativeScannerAssessmentReviewVersion === 1
        }
        scopeKey={JSON.stringify([
          key,
          assessmentContext,
          pending?.selection_token ?? token,
        ])}
        findings={selected}
        editing={editingTarget}
        setEditing={setEditingTarget}
        onChange={(id, choice) => {
          const row = selected.get(id);
          if (!row) return;
          if (rejected) {
            const old = rejected.target_choices?.[id];
            if (!old && !choice) return;
            if (
              old &&
              choice &&
              old.repo_id === choice.target.repo_id &&
              old.repo_connector_id === choice.target.repo_connector_id &&
              old.commit_sha === choice.target.commit_sha
            )
              return;
            try {
              forget(rejected);
            } catch {
              setStorageError(true);
              return;
            }
            setCorrectedToken(rejected.selection_token);
            setCursors([]);
            setAssessmentContext(rejected.context_version);
            setPending(null);
            setReviewing(true);
            submit.reset();
          }
          const next = new Map(selected);
          next.set(id, { name: row.name, choice });
          setSelected(next);
        }}
      />
    );
  }
  const rejectedTargets =
    !!pending?.target_choices &&
    errorStatus === 422 &&
    submit.error instanceof DefenseFactoryRequestError &&
    submit.error.code === "invalid_request" &&
    submit.variables?.request.request_id === pending.request_id &&
    !admission.isFetching;
  if (
    pending &&
    canBrowse &&
    canSubmit &&
    submit.error instanceof DefenseFactoryRequestError &&
    ((submit.error.status === 409 &&
      ["project_selection_changed", "scanner_review_changed"].includes(
        submit.error.code ?? "",
      )) ||
      (submit.error.status === 413 && !!pending.assessment_version)) &&
    submit.variables?.request.request_id === pending.request_id
  ) {
    return (
      <div
        ref={focusImportStatus}
        tabIndex={-1}
        data-scanner-review
        className="space-y-3"
      >
        <p role="status">
          {submit.error.status === 413 ? (
            <FormattedMessage
              id="defenseFactory.scanner.reviewSizeChanged"
              defaultMessage="Choose fewer findings or publishing destinations before confirming this import."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.scanner.reviewChangedSelection"
              defaultMessage="Your selection changed or expired. Review the current findings before importing."
            />
          )}
        </p>
        <WorkbenchButton
          onClick={() => {
            try {
              if (
                restoreRequest(key, target)?.request_id !== pending.request_id
              )
                throw new Error("Saved import changed");
              forget(pending);
              sessionStorage.removeItem(key + ":check-after");
            } catch {
              setStorageError(true);
              return;
            }
            queries.removeQueries({
              queryKey: ["scanner-preview", scope, target],
            });
            queries.removeQueries({
              queryKey: ["scanner-preview-page", scope, target],
            });
            setCorrectedToken(undefined);
            setCursors([]);
            setFilter("");
            setSelected(new Map());
            setAssessmentContext(undefined);
            setEditingTarget(undefined);
            setReviewing(false);
            setWaitUntil(0);
            setPending(null);
            submit.reset();
            void admission.refetch();
          }}
        >
          <FormattedMessage
            id="defenseFactory.scanner.reviewAgain"
            defaultMessage="Review selection again"
          />
        </WorkbenchButton>
        {storageError && (
          <FormattedMessage
            id="defenseFactory.wiz.storageDenied"
            defaultMessage="This tab could not save the request for retry."
          />
        )}
      </div>
    );
  }
  if (target.provider === "wiz" && page.isError) {
    const status =
      page.error instanceof DefenseFactoryRequestError
        ? page.error.status
        : undefined;
    const scopeName = target.wiz_filters?.repository ? "view" : "project";
    return (
      <div className="df-wiz-read-error">
        <WorkbenchButton
          disabled={page.isFetching}
          onClick={() => void page.refetch()}
        >
          <FormattedMessage
            id="defenseFactory.wiz.retryPreview"
            defaultMessage="Retry preview"
          />
        </WorkbenchButton>
        <p role="status">
          {status === 401 ? (
            <FormattedMessage
              id="defenseFactory.wiz.previewUnauthorized"
              defaultMessage="Wiz sign-in is required to preview findings. Check your connection and try again."
            />
          ) : status === 403 ? (
            <FormattedMessage
              id="defenseFactory.wiz.previewForbidden"
              defaultMessage="This account does not have permission to preview findings for this {scopeName, select, view {saved view} other {project}}."
              values={{ scopeName }}
            />
          ) : status === 404 ? (
            <FormattedMessage
              id="defenseFactory.wiz.previewMissing"
              defaultMessage="The {scopeName, select, view {repository in this saved view} other {selected project}} could not be found. Check the scope and try again."
              values={{ scopeName }}
            />
          ) : status === 409 &&
            page.error instanceof DefenseFactoryRequestError &&
            page.error.code === "project_selection_changed" &&
            scopeName === "project" ? (
            <ScannerProjectReadError error={page.error} />
          ) : (
            <FormattedMessage
              id="defenseFactory.wiz.previewFailed"
              defaultMessage="Couldn’t verify all findings for this {scopeName, select, view {saved view} other {project}}. Retry the preview or narrow it by severity, fix availability or CVE."
              values={{ scopeName }}
            />
          )}
        </p>
      </div>
    );
  }
  if (page.isError) {
    if (
      page.error instanceof DefenseFactoryRequestError &&
      page.error.status === 413
    )
      return (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.scanner.projectPreviewTooLarge"
            defaultMessage="This scanner project is too large to preview. Choose a smaller project to select individual findings."
          />
        </p>
      );
    return <ScannerProjectReadError error={page.error} />;
  }
  if (
    pending === undefined ||
    !canBrowse ||
    (pending && !canSubmit) ||
    (refused && errorStatus !== 413 && !rejectedTargets) ||
    (pending &&
      (pending.context_version !== admission.data?.context.context_version ||
        (pending.assess_after_import &&
          !admission.data?.canAssess &&
          !(
            pending.assessment_version &&
            admission.data?.context.nativeScannerAssessmentReviewVersion === 1
          ))))
  )
    return (
      <div
        data-scanner-review={pending ? true : undefined}
        className="space-y-3"
      >
        <p
          role="status"
          ref={pending ? focusImportStatus : undefined}
          tabIndex={-1}
        >
          {pending?.target_choices && refused ? (
            <FormattedMessage
              id="defenseFactory.scanner.selectionRefused"
              defaultMessage="The import with your selected targets was refused. Your original choices are saved. Check your recent imports before making a new selection."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.wiz.importUnavailable"
              defaultMessage="This selection cannot be imported here. Check your recent imports."
            />
          )}
        </p>
        <WorkbenchLink
          color="ghostSecondary"
          to="/imports/activity"
          state={{ importOrigin: "settings" }}
        >
          <FormattedMessage
            id="defenseFactory.reportImport.myImports"
            defaultMessage="My recent imports"
          />
        </WorkbenchLink>
      </div>
    );
  if (pending && rejectedTargets) {
    return (
      <div ref={focusImportStatus} tabIndex={-1} data-scanner-review>
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.scanner.correctTargets"
            defaultMessage="The service rejected this target selection. Change or remove a target to review a corrected import."
          />
        </p>
        {targetEditor(pending)}
        {storageError && (
          <FormattedMessage
            id="defenseFactory.wiz.storageDenied"
            defaultMessage="This tab could not save the request for retry."
          />
        )}
      </div>
    );
  }
  if (pending && errorStatus === 413) {
    return (
      <div
        ref={focusImportStatus}
        tabIndex={-1}
        data-scanner-review
        role="status"
      >
        <FormattedMessage
          id="defenseFactory.wiz.tooLarge"
          defaultMessage="This selection exceeds the import size limit."
        />
        <WorkbenchButton
          onClick={() => {
            try {
              forget(pending);
            } catch {
              setStorageError(true);
              return;
            }
            setPending(null);
            setReviewing(false);
            submit.reset();
          }}
        >
          <FormattedMessage
            id="defenseFactory.wiz.narrow"
            defaultMessage="Narrow selection"
          />
        </WorkbenchButton>
        {storageError && (
          <FormattedMessage
            id="defenseFactory.wiz.storageDenied"
            defaultMessage="This tab could not save the request for retry."
          />
        )}
      </div>
    );
  }
  const next = page.data?.next_cursor;
  const search = filter.trim().toLocaleLowerCase();
  const wizView =
    target.provider === "wiz" &&
    admission.data?.context.nativeScannerAssessmentReviewVersion === 1
      ? first.data?.wiz_view
      : undefined;
  const rows = scannerOccurrenceLabels(
    page.data?.findings ?? [],
    target.provider === "wiz",
  );
  const shown = rows.filter(
    (row) =>
      row.name.toLocaleLowerCase().includes(search) ||
      row.id.toLocaleLowerCase().includes(search),
  );
  return (
    <div
      data-scanner-review={reviewing || pending ? true : undefined}
      className="flex w-full min-w-0 flex-col items-start gap-3 text-sm"
    >
      {refreshCounts && !reviewing && !pending && (
        <div className="flex flex-col items-start gap-1">
          <p role="status" className="text-secondary">
            <FormattedMessage
              id="defenseFactory.wiz.refreshedDraftCounts"
              defaultMessage="{retained, plural, one {# previous selection remains} other {# previous selections remain}} in your draft. {removed, plural, =0 {All still match this view.} one {# finding no longer matches this view.} other {# findings no longer match this view.}} Matching findings keep their repository and commit choices."
              values={refreshCounts}
            />
          </p>
          {selected.size > 0 && wizCheckoutEditor(false)}
        </div>
      )}
      {discoveryAllowsSubmit && !canSubmit && !pending && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.scanner.inspectOnly"
            defaultMessage="You can review these findings here. Connected import is unavailable."
          />
        </p>
      )}
      {!pending && !reviewing && (
        <>
          {(filter !== "" ||
            (page.data?.findings.length ?? 0) > 1 ||
            cursors.length > 0 ||
            (next && !cursors.includes(next))) && (
            <label className="df-scanner-field">
              <FormattedMessage
                id="defenseFactory.wiz.filterFindings"
                defaultMessage="Filter this page"
              />
              <input
                type="search"
                placeholder={intl.formatMessage({
                  id: "defenseFactory.scanner.filterPlaceholder",
                  defaultMessage: "Filter by title or ID",
                })}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            </label>
          )}
          <div className="max-h-64 w-full divide-y divide-token-border-light overflow-y-auto">
            {shown.map((row) => (
              <ScannerOccurrenceRow key={row.id} row={row}>
                {canSubmit && (
                  <Checkbox
                    aria-label={row.name}
                    checked={selected.has(row.id)}
                    disabled={
                      !selected.has(row.id) &&
                      selected.size >= maxScannerSelection
                    }
                    onCheckedChange={(value) => {
                      const checked = value === true;
                      setSelected((previous) => {
                        const updated = new Map(previous);
                        if (checked) updated.set(row.id, { name: row.name });
                        else updated.delete(row.id);
                        return updated;
                      });
                    }}
                  />
                )}
              </ScannerOccurrenceRow>
            ))}
            {!shown.length && (
              <p>
                <FormattedMessage
                  id="defenseFactory.wiz.noVisibleFindings"
                  defaultMessage="No matching findings on this page."
                />
              </p>
            )}
          </div>
          {(cursors.length > 0 || (next && !cursors.includes(next))) && (
            <div className="flex flex-wrap gap-2">
              {!!cursors.length && (
                <WorkbenchButton
                  color="ghost"
                  onClick={() => setCursors(cursors.slice(0, -1))}
                >
                  <FormattedMessage
                    id="defenseFactory.wiz.previousFindings"
                    defaultMessage="Previous findings"
                  />
                </WorkbenchButton>
              )}
              {next && !cursors.includes(next) && (
                <WorkbenchButton
                  color="ghost"
                  onClick={() => setCursors([...cursors, next])}
                >
                  <FormattedMessage
                    id="defenseFactory.wiz.moreFindings"
                    defaultMessage="More findings"
                  />
                </WorkbenchButton>
              )}
            </div>
          )}
        </>
      )}
      {canSubmit && (
        <>
          {!reviewing && !pending && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {" "}
                <p role="status">
                  <FormattedMessage
                    id="defenseFactory.scanner.findingsSelected"
                    defaultMessage="{count, plural, =0 {Select findings to import.} one {# finding selected} other {# findings selected}}"
                    values={{ count: selected.size }}
                  />
                </p>{" "}
                {!!selected.size && (
                  <WorkbenchButton
                    color="ghost"
                    size="compact"
                    onClick={() => setSelected(new Map())}
                  >
                    <FormattedMessage
                      id="defenseFactory.wiz.clearFindings"
                      defaultMessage="Clear selection"
                    />
                  </WorkbenchButton>
                )}
              </div>
              {canAssess && !nativeWizReview && (
                <div>
                  <ReportAssessmentChoice
                    checked={assessAfterImport}
                    onChange={(checked) =>
                      checked
                        ? setAssessmentContext(
                            admission.data?.context.context_version,
                          )
                        : clearAssessment()
                    }
                  />
                  <p>
                    <FormattedMessage
                      id="defenseFactory.wiz.assessEligible"
                      defaultMessage="Choose a repository and revision during review. Findings without a target stay private until you choose one."
                    />
                  </p>
                </div>
              )}
            </>
          )}
          {assessmentChanged && (
            <div role="status">
              <FormattedMessage
                id="defenseFactory.scanner.assessmentChanged"
                defaultMessage="Assessment access changed. Review your selection again or save without assessment."
              />
              <WorkbenchButton color="ghost" onClick={clearAssessment}>
                <FormattedMessage
                  id="defenseFactory.scanner.saveOnly"
                  defaultMessage="Choose save only"
                />
              </WorkbenchButton>
            </div>
          )}
          {pending && (
            <p ref={focusImportStatus} tabIndex={-1} role="status">
              {waitUntil > Date.now() ? (
                <FormattedMessage
                  id="defenseFactory.scanner.pendingCheck"
                  defaultMessage="Your import is still processing. You can check the original request again shortly."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.scanner.checkOriginalResult"
                  defaultMessage="The import has not been confirmed. Check the original request for its result."
                />
              )}
            </p>
          )}
          {storageError && (
            <p role="alert">
              <FormattedMessage
                id="defenseFactory.wiz.storageDenied"
                defaultMessage="This tab could not save the request for retry."
              />
            </p>
          )}
          {reviewing && !pending && (
            <section className="w-full min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <p
                  ref={reviewHeading}
                  tabIndex={-1}
                  className="text-base font-medium"
                >
                  <FormattedMessage
                    id="defenseFactory.scanner.reviewCount"
                    defaultMessage="{count, plural, one {Review # finding} other {Review # findings}}"
                    values={{ count: selected.size }}
                  />
                </p>
                <WorkbenchButton
                  color="ghostSecondary"
                  size="compact"
                  onClick={() => {
                    setEditingTarget(undefined);
                    setReviewing(false);
                  }}
                >
                  <FormattedMessage
                    id="defenseFactory.import.editSelection"
                    defaultMessage="Edit selection"
                  />
                </WorkbenchButton>
              </div>
              {admission.data?.context.nativeScannerAssessmentReviewVersion !==
                1 && (
                <p className="break-words text-secondary">{projectName}</p>
              )}
              {assessAfterImport &&
                canAssess &&
                !assessmentChanged &&
                targetEditor()}
              {admission.data?.context.nativeScannerAssessmentReviewVersion ===
                1 &&
                token && (
                  <ScannerIntakeReview
                    sourceProject={projectName}
                    wizTargets={
                      target.provider === "wiz"
                        ? {
                            findings: selected,
                            onApply: setSelected,
                            onRefreshPreview: () =>
                              onRefreshPreview(
                                target.wiz_filters?.repository &&
                                  canSubmit &&
                                  contextVersion
                                  ? {
                                      contextVersion,
                                      findings: selected,
                                    }
                                  : undefined,
                              ),
                            editor: wizCheckoutEditor,
                          }
                        : undefined
                    }
                    input={{
                      ...target,
                      operation: "reviewSelection",
                      selection_token: token,
                      occurrence_ids: [...selected.keys()],
                      ...(target.provider === "wiz" && {
                        finding_checkouts: Object.fromEntries(
                          Array.from(selected).flatMap(([id, row]) =>
                            row.choice ? [[id, row.choice.target]] : [],
                          ),
                        ),
                      }),
                    }}
                    contextVersion={admission.data.context.context_version}
                    workspace={scope.workspaceId}
                    disabled={
                      !canSubmit ||
                      checkingAccess ||
                      submit.isPending ||
                      page.isFetching ||
                      editingTarget !== undefined
                    }
                    onConfirm={start}
                  />
                )}
            </section>
          )}
          {!reviewing && !pending && (
            <WizViewImport
              matches={wizView}
              disabled={
                !!search ||
                page.isFetching ||
                checkingAccess ||
                editingTarget !== undefined
              }
              onReview={(ids) => {
                const names = new Map(
                  [
                    ...(first.data?.findings ?? []),
                    ...(page.data?.findings ?? []),
                  ].map(({ id, name }) => [id, name] as const),
                );
                setSelected(
                  new Map(
                    ids.map((id) => [
                      id,
                      selected.get(id) ?? { name: names.get(id) ?? id },
                    ]),
                  ),
                );
                setReviewing(true);
              }}
            />
          )}
          {!reviewing && !pending && (
            <WorkbenchButton
              ref={reviewButton}
              disabled={
                !selected.size ||
                page.isFetching ||
                checkingAccess ||
                editingTarget !== undefined
              }
              onClick={() => setReviewing(true)}
            >
              <FormattedMessage
                id="defenseFactory.import.reviewTitle"
                defaultMessage="Review import"
              />
            </WorkbenchButton>
          )}
          {pending && (
            <WorkbenchButton
              disabled={
                submit.isPending ||
                waitUntil > Date.now() ||
                !selected.size ||
                checkingAccess ||
                assessmentChanged ||
                editingTarget !== undefined
              }
              onClick={() => start()}
            >
              <FormattedMessage
                id="defenseFactory.scanner.recoverImport"
                defaultMessage="Check original import"
              />
            </WorkbenchButton>
          )}
          {reviewing &&
            !pending &&
            admission.data?.context.nativeScannerAssessmentReviewVersion !==
              1 && (
              <ConnectedScannerConfirmation
                workspace={scope.workspaceId}
                count={selected.size}
                canAssess={assessAfterImport}
                disabled={
                  !canSubmit ||
                  submit.isPending ||
                  page.isFetching ||
                  checkingAccess ||
                  assessmentChanged ||
                  editingTarget !== undefined
                }
                onConfirm={() => start()}
              />
            )}
        </>
      )}
    </div>
  );
}
