import { availableScannerFormats } from "./report-scanner-formats";
import { ReportAssessmentChoice } from "./report-assessment-choice";
import type { DefenseFactoryImportFiles } from "./native-imports";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  defineMessages,
  FormattedList,
  FormattedMessage,
  type MessageDescriptor,
} from "react-intl";

import { getImportUploads } from "./client";
import { useDebouncedValue } from "./use-debounced-value";
import { useLocation, useSearchParams } from "react-router";
import { detectableReportFormats } from "./report-format";
import { FileTargetPreview } from "./report-file-target-preview";
import { ReportImportDialog } from "./report-import-dialog";
import {
  inspectImportFormat,
  ReportFormatNotice,
} from "./report-import-format";
import { ReportImportProgress } from "./report-import-progress";
import {
  loadTrackedReports,
  saveTrackedReports,
  isValidSourceKey,
  loadPendingImport,
  loadUploadedReport,
  loadReportUploadRequest,
  saveReportUploadRequest,
  saveUploadedReport,
  type FileImportRequest,
  type TrackedReport,
} from "./pending-import-request";
import {
  PrivateImportScope,
  type PrivateImportIdentity,
} from "./private-import-scope";
import {
  loadReportIdentity,
  readReportSource,
  saveReportIdentity,
} from "./report-source";
import {
  ScannerIntakeReview,
  type ReviewedAction,
} from "./scanner-intake-review";
import { ReportIntakeConfirmation } from "./report-intake-confirmation";
import { ReportUpload, type UploadedReportFile } from "./report-upload";
import {
  WorkbenchButton,
  WorkbenchInput,
  WorkbenchLink,
} from "./workbench/controls";
import { WorkbenchState } from "./workbench/layout";

type Format = FileImportRequest["input"]["format"];

const formatLabels = {
  "snyk.issues_csv.v1": "Snyk issues CSV",
  "snyk.open_source_json.v1": "Snyk Open Source CLI JSON",
  "snyk.plugin_export.v1": "Snyk plugin export",
  "snyk.sarif.v2_1_0": "Snyk SARIF 2.1.0",
  "endor.findings_json.v1": "Endor findings JSON",
  "endor.sarif.v1": "Endor SARIF",
  "wiz.vulnerability_json.v1": "Wiz vulnerability JSON",
  "wiz.vulnerability_csv.v1": "Wiz Detailed CSV",
  "security.findings.v1": "Security findings v1",
};

const formatHelp: Partial<
  Record<keyof typeof formatLabels, MessageDescriptor>
> = defineMessages({
  "wiz.vulnerability_json.v1": {
    id: "defenseFactory.reportImport.wizExportHelp",
    defaultMessage:
      "In Wiz Vulnerability Findings, export package vulnerabilities as JSON with Detailed columns. Raw Events and SAST reports aren’t supported. A GraphQL response with errors or more pages is incomplete. After upload, enter the tenant ID for the Wiz account that exported the report.",
    description:
      "Help users choose a complete Wiz findings report and identify its source tenant.",
  },
  "wiz.vulnerability_csv.v1": {
    id: "defenseFactory.reportImport.wizDetailedCsvHelp",
    defaultMessage:
      "Enter the Wiz tenant ID that exported this Detailed CSV. The GitHub repository URL identifies the asset.",
    description:
      "Identify the source account separately from the affected GitHub asset.",
  },
});

export function ReportImport() {
  return (
    <ReportImportDialog>
      <ReportImportContent />
    </ReportImportDialog>
  );
}

export function ReportImportContent() {
  return (
    <PrivateImportScope>
      {(scope) => <ReportImportForm scope={scope} />}
    </PrivateImportScope>
  );
}

function ReportImportForm({ scope }: { scope: PrivateImportIdentity }) {
  const [search] = useSearchParams();
  const location = useLocation();
  const requestedProvider = search.get("provider");
  const selectedProvider =
    requestedProvider === "snyk" ||
    requestedProvider === "wiz" ||
    requestedProvider === "endor"
      ? requestedProvider
      : null;
  const [uploads, setUploads] = useState<DefenseFactoryImportFiles | null>();
  const [capabilityError, setCapabilityError] = useState(false);
  const [generation, setGeneration] = useState(0);
  const contextQuery = useQuery({
    queryKey: ["report-import-context", scope, generation],
    queryFn: () => {
      if (uploads == null) throw new Error("Report files unavailable");
      return uploads.getContext();
    },
    enabled: scope.workspaceId != null && uploads != null,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const context =
    contextQuery.isFetchedAfterMount && !contextQuery.error
      ? contextQuery.data
      : undefined;
  const canReadJobs =
    scope.workspaceId != null &&
    !contextQuery.isFetching &&
    context?.nativeJobVersion === 1 &&
    context.can_read === true;
  const canCreateJob = canReadJobs && context?.can_create_import_jobs === true;
  const canUpload = scope.workspaceId != null && context?.can_upload === true;
  const canStartImport = canCreateJob && canUpload;
  const canAssess = context?.can_assess_after_import === true;
  const [assessAfterImport, setAssessAfterImport] = useState(false);
  const fieldId = useId();
  const [selectedFile, setSelectedFile] = useState<UploadedReportFile | null>(
    null,
  );
  const [receiptId, setReceiptId] = useState(() =>
    selectedProvider
      ? null
      : loadUploadedReport(scope, loadPendingImport(scope)),
  );
  const [recoveryId, setRecoveryId] = useState(() =>
    loadReportUploadRequest(scope, selectedProvider),
  );
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
    null,
  );
  const [retriedOriginal, setRetriedOriginal] = useState(false);
  const [uploadView, setUploadView] = useState(0);
  const startedRequestId = useRef<string | null>(null);
  const receiptQuery = useQuery({
    queryKey: ["report-import-file", scope, receiptId, recoveryId],
    queryFn: async () => {
      if (uploads == null || (receiptId == null && recoveryId == null))
        throw new Error("Report file unavailable");
      const result =
        receiptId != null
          ? await uploads.getFile(receiptId)
          : await uploads.getRecoveredFile(recoveryId ?? "");
      if (result.status !== "saved") throw new Error(result.code);
      return result.file;
    },
    enabled:
      uploads != null &&
      (receiptId != null || recoveryId != null) &&
      selectedFile == null,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const file =
    selectedFile ?? (receiptQuery.error ? null : receiptQuery.data) ?? null;
  const chosenFile = useRef<File | null>(null);
  const [localReport, setLocalReport] = useState<File | null>(null);
  const [verificationAttempt, setVerificationAttempt] = useState(0);
  const setFile = (
    value: UploadedReportFile | null,
    recovered?: TrackedReport,
  ) => {
    if (value === null) {
      // ReportUpload clears its previous selection on choose, cancel, or access change.
      setAssessAfterImport(false);
      setLocalReport(recovered ? null : chosenFile.current);
      setVerificationAttempt((value) => value + 1);
      chosenFile.current = null;
    }
    const fileId = value?.id ?? recovered?.request.input.file_id ?? null;
    setSelectedRequestId(recovered?.request.request_id ?? null);
    startedRequestId.current = null;
    setRetriedOriginal(false);
    setManualSource(null);
    setSelectedFile(value);
    setReceiptId(fileId);
    setRecoveryId(null);
    const storedFile = saveUploadedReport(scope, fileId);
    const clearedRequest = saveReportUploadRequest(scope, null);
    setPersisted(storedFile && clearedRequest);
  };
  const [reports, setReports] = useState(() => loadTrackedReports(scope));
  const visibleReports = selectedProvider
    ? reports.filter(
        (report) => report.request.source.provider === selectedProvider,
      )
    : reports;
  const restored = selectedFile == null ? file : null;
  const maxBytes = context?.limits.max_upload_bytes;
  const detectionQuery = useQuery({
    queryKey: [
      "report-format",
      scope,
      fieldId,
      verificationAttempt,
      maxBytes,
      restored?.id,
      restored?.sha256,
    ],
    enabled: !!localReport && canCreateJob && maxBytes != null,
    queryFn: () => {
      if (!localReport || maxBytes == null)
        throw new Error("Report unavailable");
      return inspectImportFormat(localReport, maxBytes, restored);
    },
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const detection =
    localReport && canCreateJob ? detectionQuery.data : undefined;
  const scanners = availableScannerFormats(context);
  const acceptedExports = Object.entries(detectableReportFormats)
    .filter(([format]) =>
      scanners.some(
        (scanner) =>
          scanner.format === format &&
          (!selectedProvider || scanner.provider === selectedProvider),
      ),
    )
    .map(([, label]) => label);
  const latestReport = reports
    .filter((row) => row.request.input.file_id === file?.id)
    .pop();
  const [reviewAgain, setReviewAgain] = useState<string | undefined>();
  const trackedReport = selectedRequestId
    ? reports.find((row) => row.request.request_id === selectedRequestId)
    : latestReport?.request.request_id === reviewAgain
      ? undefined
      : latestReport;
  const recoverReport = (requestId: string) => {
    const report = reports.find((row) => row.request.request_id === requestId);
    if (!report) return;
    // Drop any local upload or download selection before showing this original.
    setUploadView((previous) => previous + 1);
    setFile(null, report);
  };
  const detectedScanner = scanners.find(({ format }) => {
    if (localReport)
      return detection?.kind === "detected" && detection.format === format;
    if (!file) return false;
    if (trackedReport) return format === trackedReport.request.input.format;
    return !!loadReportIdentity(scope, format, file);
  });
  const wrongProvider =
    detectedScanner &&
    selectedProvider &&
    detectedScanner.provider !== selectedProvider;
  const scanner = wrongProvider ? undefined : detectedScanner;
  const provider = scanner?.provider;
  const format = scanner?.format;
  const usesScannerReview =
    context?.nativeScannerAssessmentReviewVersion === 1 &&
    (provider === "wiz" || provider === "endor" || provider === "snyk");
  const legacyAssessment = !usesScannerReview && assessAfterImport;
  const [manualSource, setManualSource] = useState<{
    fileId: string;
    format: Format;
    value: string;
  } | null>(null);
  const inspect = format != null && file != null && localReport != null;
  const identityQuery = useQuery({
    queryKey: [
      "report-import-source",
      scope,
      file?.id,
      file?.sha256,
      format,
      verificationAttempt,
    ],
    enabled: inspect && canCreateJob,
    queryFn: async () => {
      if (!localReport || !format || !file)
        throw new Error("Report file unavailable");
      const identity = await readReportSource(localReport, format, file);
      if (identity.kind !== "mismatch")
        saveReportIdentity(scope, format, file, identity);
      return identity;
    },
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const identity = inspect
    ? identityQuery.data
    : (file && format && loadReportIdentity(scope, format, file)) ||
      ({
        kind: "uninspected",
      } as const);
  const manualValue =
    manualSource &&
    manualSource.fileId === file?.id &&
    manualSource.format === format
      ? manualSource.value
      : "";
  const sourceKey =
    identity?.kind === "detected"
      ? identity.value
      : identity?.kind === "missing"
        ? manualValue
        : "";
  const [persisted, setPersisted] = useState(true);
  const onAccepted = useCallback((id: string, jobId: string) => {
    setReports((rows) =>
      rows.map((row) =>
        row.request.request_id === id ? { ...row, jobId } : row,
      ),
    );
  }, []);
  useEffect(() => {
    if (!saveTrackedReports(scope, reports)) setPersisted(false);
  }, [reports, scope]);

  useEffect(() => {
    if (scope.workspaceId == null) return;
    let active = true;
    let capability: DefenseFactoryImportFiles | null = null;
    setUploads(undefined);
    setCapabilityError(false);
    void getImportUploads().then(
      (value) => {
        capability = value;
        // RPC stubs are callable; React must store this value, not invoke it.
        if (active) setUploads(() => value);
        else void value?.cancel().catch(() => {});
      },
      () => {
        if (active) setCapabilityError(true);
      },
    );
    return () => {
      active = false;
      void capability?.cancel().catch(() => {});
    };
  }, [generation, scope.workspaceId]);

  const currentFile =
    canStartImport &&
    file &&
    provider &&
    format &&
    file.contextVersion === context?.context_version;
  const typedSource = useDebouncedValue(manualValue, 250);
  const lookupSource = identity?.kind === "detected" ? sourceKey : typedSource;
  const needsCheckpoint = context?.nativeActivityVersion === 1;
  const lookupEnabled =
    !!currentFile &&
    needsCheckpoint &&
    !trackedReport &&
    lookupSource === sourceKey &&
    isValidSourceKey(lookupSource);
  const checkpoint = useQuery({
    queryKey: [
      "report-import-checkpoint",
      scope,
      file?.id,
      file?.contextVersion,
      provider,
      lookupSource,
    ],
    enabled: lookupEnabled,
    queryFn: async () => {
      if (!uploads?.listJobs || !provider || !file || !lookupEnabled)
        throw new Error("Import activity unavailable");
      const result = await uploads.listJobs(
        { provider, source_key: lookupSource, limit: 1 },
        file.contextVersion,
      );
      if (result.status !== "ok" || result.page.source_checkpoint === undefined)
        throw new Error("Source checkpoint unavailable");
      return result.page.source_checkpoint;
    },
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const ready =
    currentFile &&
    isValidSourceKey(sourceKey) &&
    (!legacyAssessment || canAssess) &&
    (!needsCheckpoint ||
      (lookupEnabled && checkpoint.isSuccess && !checkpoint.isFetching));
  const enqueue = useCallback(
    (
      failed?: FileImportRequest,
      choice?: FileImportRequest["target_selection"],
      reviewed?: ReviewedAction,
    ) => {
      if (
        !currentFile ||
        (choice && (!legacyAssessment || choice.file_sha256 !== file.sha256)) ||
        (latestReport?.request !== failed &&
          latestReport?.request.request_id !== reviewAgain) ||
        (!failed && !ready) ||
        (startedRequestId.current &&
          startedRequestId.current !== failed?.request_id &&
          startedRequestId.current !== reviewAgain)
      )
        return;
      const request: FileImportRequest = {
        ...(failed ?? {
          ...((reviewed ? reviewed.assessment_version : legacyAssessment)
            ? { assess_after_import: true }
            : {}),
          ...(choice ? { target_selection: choice } : {}),
          ...(needsCheckpoint ? { source_checkpoint: checkpoint.data } : {}),
        }),
        ...reviewed,
        request_id: reviewed?.request_id ?? crypto.randomUUID(),
        context_version: file.contextVersion,
        source: failed?.source ?? { provider, source_key: sourceKey },
        input: { type: "file", file_id: file.id, format },
      };
      const report = { request, jobId: null, fileName: file.fileName };
      // Keep the request ID recoverable even if the page closes during admission.
      if (!saveTrackedReports(scope, [...reports, report])) setPersisted(false);
      startedRequestId.current = request.request_id;
      setSelectedRequestId(null);
      setReports((rows) => [...rows, report]);
    },
    [
      file,
      currentFile,
      provider,
      format,
      scope,
      reports,
      latestReport,
      reviewAgain,
      canAssess,
      needsCheckpoint,
      checkpoint.data,
      legacyAssessment,
      ready,
      sourceKey,
    ],
  );
  const tracked = trackedReport != null;
  const background = location.state?.backgroundLocation;
  const activityReturn = {
    importOrigin:
      background?.pathname === "/scans"
        ? "scans"
        : background?.pathname === "/app-settings/integrations"
          ? "settings"
          : "findings",
    ...(background?.pathname === "/scans" && {
      scansReturnSearch: background.search,
    }),
  } as const;
  return (
    <>
      <section className="flex w-full min-w-0 flex-col gap-5">
        {context &&
          uploads &&
          !receiptQuery.isFetching &&
          receiptQuery.error && (
            <div>
              {recoveryId?.startsWith("multipart:") &&
              ["upload_pending", "upload_unconfirmed"].includes(
                receiptQuery.error.message,
              ) ? (
                <p role="status">
                  <FormattedMessage
                    id="defenseFactory.reportImport.multipartRecovery"
                    defaultMessage="The service hasn’t confirmed this upload yet. Reopen the original to check again. If parts still need uploading, you’ll need to reselect the original local file."
                  />
                </p>
              ) : (
                retriedOriginal && (
                  <p role="alert">
                    <FormattedMessage
                      id="defenseFactory.reportImport.reopenError"
                      defaultMessage="Couldn’t reopen the previous report."
                      description="A retained file reference could not be read under the current signed-in account."
                    />
                  </p>
                )
              )}
              <div className="flex flex-wrap gap-1">
                <WorkbenchButton
                  color="ghost"
                  onClick={() => {
                    setSelectedRequestId(null);
                    setRetriedOriginal(true);
                    void receiptQuery.refetch();
                  }}
                >
                  <FormattedMessage
                    id="defenseFactory.reportImport.retryReopen"
                    defaultMessage="Reopen original"
                    description="Retry reauthorizing a previously saved private report."
                  />
                </WorkbenchButton>
                <WorkbenchButton color="ghost" onClick={() => setFile(null)}>
                  <FormattedMessage
                    id="defenseFactory.reportImport.dismissReopen"
                    defaultMessage="Dismiss"
                    description="Stop trying to reopen this report in the current tab."
                  />
                </WorkbenchButton>
              </div>
            </div>
          )}
        {scope.workspaceId == null ? (
          <WorkbenchState>
            <FormattedMessage
              id="defenseFactory.reportImport.chooseWorkspace"
              defaultMessage="Select a workspace before importing a report."
              description="Report uploads need a selected workspace."
            />
          </WorkbenchState>
        ) : capabilityError ? (
          <WorkbenchState
            tone="danger"
            action={
              <WorkbenchButton
                onClick={() => setGeneration((value) => value + 1)}
              >
                <FormattedMessage
                  id="defenseFactory.reportImport.retryHost"
                  defaultMessage="Try again"
                  description="Retry acquiring the host's report upload capability."
                />
              </WorkbenchButton>
            }
          >
            <FormattedMessage
              id="defenseFactory.reportImport.hostError"
              defaultMessage="Couldn’t connect to report uploads."
              description="The host capability request failed; support has not been determined."
            />
          </WorkbenchState>
        ) : uploads === null ? (
          <ReportUpload uploads={null} onFileChange={setFile} />
        ) : uploads === undefined || (contextQuery.isFetching && !context) ? (
          <WorkbenchState loading>
            <FormattedMessage
              id="defenseFactory.reportImport.checkingAccess"
              defaultMessage="Checking report import access…"
              description="Fetch current workspace capabilities before accepting a report."
            />
          </WorkbenchState>
        ) : contextQuery.error ? (
          <WorkbenchState
            tone="danger"
            action={
              <WorkbenchButton onClick={() => void contextQuery.refetch()}>
                <FormattedMessage
                  id="defenseFactory.reportImport.retryAccess"
                  defaultMessage="Try again"
                  description="Retry report import capability lookup."
                />
              </WorkbenchButton>
            }
          >
            <FormattedMessage
              id="defenseFactory.reportImport.accessError"
              defaultMessage="Couldn’t check report import access."
              description="Current report import permissions are unknown."
            />
          </WorkbenchState>
        ) : !canUpload && !receiptId && !recoveryId && !file ? (
          <WorkbenchState>
            <FormattedMessage
              id="defenseFactory.reportImport.rolloutUnavailable"
              defaultMessage="New report imports aren’t available in this workspace. You can still view saved findings."
              description="New imports are disabled while private reads remain available."
            />
          </WorkbenchState>
        ) : (
          <>
            {file &&
              !tracked &&
              canStartImport &&
              provider &&
              !usesScannerReview &&
              (canAssess || assessAfterImport) && (
                <div>
                  <ReportAssessmentChoice
                    checked={assessAfterImport === true}
                    onChange={setAssessAfterImport}
                  />
                  {assessAfterImport && !canAssess && (
                    <p role="status" className="mt-1 text-sm text-secondary">
                      <FormattedMessage
                        id="defenseFactory.reportImport.assessUnavailable"
                        defaultMessage="Private assessment is unavailable. Clear this choice to import the report on its own."
                        description="Explain why the selected assessment cannot be submitted after capability loss."
                      />
                    </p>
                  )}
                </div>
              )}
            <div
              onChangeCapture={(event) => {
                // ReportUpload clears the native input after selection. Keep the local
                // file only for this form and bind its metadata to the saved checksum.
                const input = event.target;
                if (
                  input instanceof HTMLInputElement &&
                  input.type === "file" &&
                  input.files?.[0]
                )
                  chosenFile.current = input.files[0];
              }}
            >
              <ReportUpload
                key={uploadView}
                uploads={uploads}
                onFileChange={setFile}
                savedFile={file}
                sourceDetails={
                  identity?.kind === "detected" && (
                    <p className="break-words">
                      <FormattedMessage
                        id="defenseFactory.reportImport.detectedSource"
                        defaultMessage="{provider, select, endor {Endor namespace from tenant_meta.namespace} other {Snyk organization ID from ORG_PUBLIC_ID}}: {value}"
                        description="Show the original report field that identifies every finding’s scanner account."
                        values={{ provider, value: identity.value }}
                      />
                    </p>
                  )
                }
                canUpload={canUpload}
                onRequestId={(id) =>
                  setPersisted(
                    saveReportUploadRequest(scope, id, selectedProvider),
                  )
                }
              />
            </div>
            {!canCreateJob && (
              <WorkbenchState>
                <FormattedMessage
                  id="defenseFactory.reportImport.processingUnavailable"
                  defaultMessage="You can save and download the original report. Processing its findings isn’t available yet."
                  description="File storage is available independently of report-job admission."
                />
              </WorkbenchState>
            )}
            {canCreateJob && (
              <div className="flex flex-col gap-4">
                {canUpload &&
                  !format &&
                  (!file || localReport) &&
                  acceptedExports.length > 0 && (
                    <p className="text-sm text-secondary">
                      <FormattedMessage
                        id="defenseFactory.reportImport.acceptedExports"
                        defaultMessage="You can import {formats}."
                        values={{
                          formats: (
                            <FormattedList
                              type="disjunction"
                              value={acceptedExports}
                            />
                          ),
                        }}
                        description="Scanner exports this workspace can recognize and process from the file chooser."
                      />
                    </p>
                  )}
                {format && formatHelp[format] && (
                  <p className="text-sm text-secondary">
                    <FormattedMessage {...formatHelp[format]} />
                  </p>
                )}
                {wrongProvider ? (
                  <p role="alert" className="text-sm">
                    <FormattedMessage
                      id="defenseFactory.reportImport.otherProvider"
                      defaultMessage="This file contains {format}. Choose a report from the selected scanner, or open its integration in Settings."
                      values={{ format: formatLabels[detectedScanner.format] }}
                    />
                  </p>
                ) : scanners.length === 0 ? (
                  <WorkbenchState>
                    <FormattedMessage
                      id="defenseFactory.reportImport.noScanners"
                      defaultMessage="Scanner report processing isn’t available in this workspace. You can still save the original file."
                      description="The native host offers no eligible scanner export."
                    />
                  </WorkbenchState>
                ) : (
                  <div className="text-sm" aria-live="polite">
                    <ReportFormatNotice
                      detection={detection}
                      label={format && formatLabels[format]}
                      checking={detectionQuery.isFetching}
                      failed={detectionQuery.isError}
                    />
                  </div>
                )}
                {file && scanners.length > 0 && (
                  <div
                    className="flex flex-col gap-2 text-sm"
                    aria-live="polite"
                  >
                    {identity?.kind === "detected" ? (
                      (provider === "endor" || identity.label) && (
                        <FormattedMessage
                          id="defenseFactory.reportImport.sourceOrganization"
                          defaultMessage="{provider, select, endor {Endor namespace} other {Snyk organization}}: {organization}"
                          values={{
                            provider,
                            organization:
                              provider === "endor"
                                ? identity.value
                                : identity.label,
                          }}
                        />
                      )
                    ) : format && identity?.kind === "missing" ? (
                      <>
                        <label htmlFor={`${fieldId}-source`}>
                          <FormattedMessage
                            id="defenseFactory.reportImport.source"
                            defaultMessage="Source account or organization"
                            description="Stable namespace that identifies the scanner's source account."
                          />
                        </label>
                        <WorkbenchInput
                          id={`${fieldId}-source`}
                          value={manualValue}
                          onChange={(event) =>
                            setManualSource({
                              fileId: file.id,
                              format,
                              value: event.target.value,
                            })
                          }
                          aria-describedby={`${fieldId}-source-help`}
                        />
                        <p
                          id={`${fieldId}-source-help`}
                          className="text-secondary"
                        >
                          <FormattedMessage
                            id="defenseFactory.reportImport.scannerSourceHelp"
                            defaultMessage="{provider, select, endor {Enter the Endor namespace used to export these findings.} snyk {Enter the organization ID from the exporting Snyk organization’s settings.} other {Enter the Wiz tenant ID for the tenant that exported this report.}} Use the same identifier each time you import from this source."
                            description="Explain which scanner identifier is required when it cannot be read from the original."
                            values={{ provider }}
                          />
                        </p>
                        {manualValue !== "" &&
                          !isValidSourceKey(manualValue) && (
                            <p role="alert">
                              <FormattedMessage
                                id="defenseFactory.reportImport.invalidSource"
                                defaultMessage="Use a shorter identifier without surrounding spaces or invalid characters."
                                description="Source namespace validation matches the producer contract."
                              />
                            </p>
                          )}
                      </>
                    ) : (restored && !format && !tracked) ||
                      identity?.kind === "mismatch" ? (
                      <label>
                        {(detection?.kind === "mismatch" ||
                          identity?.kind === "mismatch") && (
                          <span className="block" role="alert">
                            <FormattedMessage
                              id="defenseFactory.reportImport.originalMismatch"
                              defaultMessage="This file doesn’t match the saved report."
                              description="The selected bytes did not match the private file receipt."
                            />
                          </span>
                        )}
                        <FormattedMessage
                          id="defenseFactory.reportImport.verifyOriginal"
                          defaultMessage="Choose the original file to verify its source. The file must match the saved report."
                          description="Ask for a local copy to inspect against the saved checksum without uploading again."
                        />
                        <input
                          type="file"
                          className="block"
                          onChange={(event) => {
                            const original = event.currentTarget.files?.[0];
                            event.currentTarget.value = "";
                            if (original) {
                              setLocalReport(original);
                              setVerificationAttempt(
                                (previous) => previous + 1,
                              );
                            }
                          }}
                        />
                      </label>
                    ) : !format || tracked ? null : identity == null &&
                      !identityQuery.error ? (
                      <FormattedMessage
                        id="defenseFactory.reportImport.readingSource"
                        defaultMessage="Checking the report’s source account…"
                        description="Read source metadata from the selected file before enabling submission."
                      />
                    ) : (
                      <p role="alert">
                        <FormattedMessage
                          id="defenseFactory.reportImport.ambiguousSource"
                          defaultMessage="Couldn’t confirm a single source for every finding. Choose a complete export from one scanner account or organization."
                          description="Block processing when the original has conflicting or incomplete identities."
                        />
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
        {context && uploads && receiptQuery.isFetching && !file && (
          <WorkbenchState loading>
            <FormattedMessage
              id="defenseFactory.reportImport.reopening"
              defaultMessage="Checking saved report…"
              description="Reauthorize and load a saved private report after reopening the page."
            />
          </WorkbenchState>
        )}
        {!persisted && (
          <p role="status" className="text-sm">
            <FormattedMessage
              id="defenseFactory.reportImport.storageUnavailable"
              defaultMessage="Keep this page open until the report is confirmed. This host could not save its reference for a page refresh."
              description="Be explicit when the browser does not permit session storage for retry state."
            />
          </p>
        )}
        {lookupEnabled && checkpoint.isFetching && (
          <p role="status">
            <FormattedMessage
              id="defenseFactory.reportImport.checkingSource"
              defaultMessage="Checking this source’s import history…"
            />
          </p>
        )}
        {lookupEnabled && checkpoint.isError && (
          <div>
            <p role="alert">
              <FormattedMessage
                id="defenseFactory.reportImport.sourceUnavailable"
                defaultMessage="Couldn’t check this source’s import history."
              />
            </p>
            <WorkbenchButton
              color="ghost"
              onClick={() => void checkpoint.refetch()}
            >
              <FormattedMessage
                id="defenseFactory.reportImport.retrySource"
                defaultMessage="Check again"
              />
            </WorkbenchButton>
          </div>
        )}
        {file &&
          canStartImport &&
          !tracked &&
          (usesScannerReview && currentFile && ready && format ? (
            <ScannerIntakeReview
              input={{
                operation: "reviewFile",
                source: { provider, source_key: sourceKey },
                input: { type: "file", file_id: file.id, format },
              }}
              contextVersion={file.contextVersion}
              workspace={scope.workspaceId}
              disabled={!ready}
              onConfirm={(action) => enqueue(undefined, undefined, action)}
            />
          ) : context?.nativeFileTargetPreviewVersion === 1 &&
            legacyAssessment &&
            provider &&
            format ? (
            <FileTargetPreview
              key={JSON.stringify([
                scope,
                file.id,
                file.sha256,
                file.contextVersion,
                provider,
                format,
                sourceKey,
              ])}
              scopeKey={JSON.stringify([
                scope,
                file.id,
                file.sha256,
                file.contextVersion,
                provider,
                format,
                sourceKey,
              ])}
              file={file}
              format={format}
              ready={!!ready}
              workspace={scope.workspaceId}
              submit={(choice) => enqueue(undefined, choice)}
            />
          ) : (
            <ReportIntakeConfirmation
              workspace={scope.workspaceId}
              scopeKey={JSON.stringify([
                file.id,
                file.contextVersion,
                provider,
                sourceKey,
              ])}
              disabled={!ready}
              onPrivate={() => enqueue()}
              privateLabel={
                legacyAssessment ? (
                  <FormattedMessage
                    id="defenseFactory.scanner.confirmAssessment"
                    defaultMessage="Import and assess privately"
                  />
                ) : (
                  <FormattedMessage
                    id="defenseFactory.reportImport.confirmPrivate"
                    defaultMessage="Import findings privately"
                  />
                )
              }
            />
          ))}
        {trackedReport && (
          <ReportImportProgress
            key={trackedReport.request.request_id}
            activityReturn={activityReturn}
            scope={scope}
            jobs={uploads}
            report={trackedReport}
            originalAvailable={file?.id === trackedReport.request.input.file_id}
            startOnMount={
              startedRequestId.current === trackedReport.request.request_id
            }
            canSubmit={
              canCreateJob &&
              trackedReport.request.context_version === context?.context_version
            }
            canRead={
              canReadJobs &&
              trackedReport.request.context_version === context?.context_version
            }
            onAccepted={onAccepted}
            onImportAgain={
              currentFile && latestReport === trackedReport
                ? () => {
                    if (trackedReport.request.assessment_version) {
                      setSelectedRequestId(null);
                      setReviewAgain(trackedReport.request.request_id);
                    } else enqueue(trackedReport.request);
                  }
                : undefined
            }
          />
        )}
        {canReadJobs && visibleReports.some((row) => row !== trackedReport) && (
          <label className="flex flex-col gap-1 text-sm">
            <FormattedMessage
              id="defenseFactory.reportImport.recoverSaved"
              defaultMessage="Recover a saved import"
              description="Select a previous private import in this tab for manual recovery."
            />
            <select
              value=""
              onChange={(event) => recoverReport(event.target.value)}
            >
              <option value="">—</option>
              {visibleReports.map(
                (row, index) =>
                  row !== trackedReport && (
                    <option
                      key={row.request.request_id}
                      value={row.request.request_id}
                    >
                      <FormattedMessage
                        id="defenseFactory.reportImport.previousNumber"
                        defaultMessage="Import {number}"
                        description="Private tab history entry before the original is reauthorized."
                        values={{ number: index + 1 }}
                      />
                    </option>
                  ),
              )}
            </select>
          </label>
        )}
        <WorkbenchLink
          className="self-start"
          color="ghostSecondary"
          to="/imports/activity"
          replace={!!background}
          state={{ backgroundLocation: background, ...activityReturn }}
        >
          <FormattedMessage
            id="defenseFactory.reportImport.myImports"
            defaultMessage="My recent imports"
          />
        </WorkbenchLink>
      </section>
    </>
  );
}
