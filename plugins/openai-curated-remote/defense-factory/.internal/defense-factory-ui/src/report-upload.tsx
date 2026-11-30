import {
  defenseFactoryImportFileSchema,
  type DefenseFactoryImportFileAction,
  type DefenseFactoryImportUploadFailure,
  type DefenseFactoryImportUploadResult,
  type DefenseFactoryImportUploads,
} from "@oai/first-party-plugin-bridge/defense-factory";
import { type DefenseFactoryImportFiles } from "./native-imports";
import {
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { FormattedMessage, FormattedNumber } from "react-intl";

import { DateTime } from "./ui";
import { WorkbenchButton } from "./workbench/controls";
import { WorkbenchState } from "./workbench/layout";

export type UploadedReportFile = Extract<
  DefenseFactoryImportUploadResult,
  { status: "saved" }
>["file"];

type Selection = {
  file: File;
  params: Parameters<DefenseFactoryImportUploads["create"]>[0];
  uploads: DefenseFactoryImportFiles;
  action?: DefenseFactoryImportFileAction;
};
type FailureCode = DefenseFactoryImportUploadFailure["code"];
type UploadState =
  | { status: "empty" | "invalid" }
  | { status: "selected" | "uploading"; selection: Selection }
  | { status: "failed"; selection: Selection; code: FailureCode }
  | { status: "saved"; file: UploadedReportFile };

function canResume(code: FailureCode): boolean {
  return (
    code === "upload_unconfirmed" ||
    code === "sign_in_refresh_required" ||
    code === "upload_pending" ||
    code === "upload_rate_limited"
  );
}

function needsNewAction(code: FailureCode): boolean {
  return code === "upload_unavailable" || code === "upload_busy";
}

function UploadFailure({ code }: { code: FailureCode }) {
  if (code === "sign_in_refresh_required")
    return (
      <FormattedMessage
        id="defenseFactory.reportUpload.signInRequired"
        defaultMessage="Sign in again, then try again to continue the same upload."
        description="Renew sign-in before retrying the retained upload action."
      />
    );
  if (code === "context_changed")
    return (
      <FormattedMessage
        id="defenseFactory.reportUpload.contextChanged"
        defaultMessage="Your account or workspace changed. Check your current workspace, then choose the report again."
        description="A report upload cannot continue after its signed-in context changes."
      />
    );
  if (code === "access_denied")
    return (
      <FormattedMessage
        id="defenseFactory.reportUpload.accessDenied"
        defaultMessage="You don’t have permission to upload reports in this workspace."
        description="The server denied a report upload."
      />
    );
  if (needsNewAction(code))
    return (
      <FormattedMessage
        id="defenseFactory.reportUpload.restart"
        defaultMessage="The upload couldn’t continue. Try again to start a new upload of the selected report."
        description="A terminal host action requires a new upload of the retained file selection."
      />
    );
  if (canResume(code))
    return (
      <FormattedMessage
        id="defenseFactory.reportUpload.unconfirmed"
        defaultMessage="The upload hasn’t been confirmed. Try again to continue the same upload."
        description="Retry the retained upload action after a temporary or uncertain result."
      />
    );
  return (
    <FormattedMessage
      id="defenseFactory.reportUpload.chooseAgain"
      defaultMessage="This upload can’t be continued. Choose the report again to start a new upload."
      description="A canceled, expired or invalid upload needs a fresh file selection."
    />
  );
}

/** The host owns transfer, request identity and account-bound authorization. */
export function ReportUpload({
  uploads,
  onFileChange,
  savedFile = null,
  sourceDetails,
  canUpload = true,
  onRequestId,
}: {
  uploads: DefenseFactoryImportFiles | null | undefined;
  savedFile?: UploadedReportFile | null;
  sourceDetails?: ReactNode;
  canUpload?: boolean;
  onRequestId?: (id: string) => void;
  onFileChange: (file: UploadedReportFile | null) => void;
}) {
  const inputId = useId();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const active = useRef<Selection | null>(null);
  const previousUploads = useRef(uploads);
  const [view, setView] = useState<{
    uploads: typeof uploads;
    state: UploadState;
  }>({ uploads, state: { status: "empty" } });
  // Never show the previous account-bound capability's file while effects clean up.
  const state: UploadState =
    view.uploads !== uploads
      ? { status: "empty" }
      : view.state.status === "empty" && savedFile != null
        ? { status: "saved", file: savedFile }
        : view.state;
  const update = (next: UploadState) => setView({ uploads, state: next });

  useLayoutEffect(() => {
    if (previousUploads.current !== uploads) {
      previousUploads.current = uploads;
      onFileChange(null);
    }
  }, [uploads, onFileChange]);

  useLayoutEffect(
    () => () => {
      const selection = active.current;
      if (selection != null && selection.uploads === uploads) {
        active.current = null;
        // The form owns the service; this view owns its selected upload action.
        void selection.action?.cancel().catch(() => {});
      }
    },
    [uploads],
  );

  const clearSelection = () => {
    const previous = active.current;
    active.current = null;
    onFileChange(null);
    setDownloadError(false);
    void previous?.action?.cancel().catch(() => {});
    update({ status: "empty" });
  };

  const upload = async () => {
    const selection = active.current;
    if (!selection || selection.uploads !== uploads) return;
    if (state.status === "failed" && needsNewAction(state.code)) {
      selection.action = undefined;
    }
    update({ status: "uploading", selection });
    let result: DefenseFactoryImportUploadResult;
    try {
      const action =
        selection.action ??
        (await selection.uploads.create(
          selection.params,
          selection.file.stream(),
        ));
      if (active.current !== selection) {
        await action.cancel();
        return;
      }
      selection.action = action;
      const requestId = await action.getRequestId();
      if (active.current !== selection) {
        await action.cancel();
        return;
      }
      onRequestId?.(requestId);
      result = await action.upload();
    } catch {
      result = {
        status: "failed",
        code: selection.action ? "upload_unconfirmed" : "upload_unavailable",
      };
    }
    if (active.current !== selection) return;
    if (result.status === "saved") {
      update({ status: "saved", file: result.file });
      onFileChange(result.file);
    } else {
      update({ status: "failed", selection, code: result.code });
    }
  };

  if (uploads === undefined)
    return (
      <WorkbenchState loading>
        <FormattedMessage
          id="defenseFactory.reportUpload.checking"
          defaultMessage="Checking report upload availability…"
          description="Wait for the signed-in host upload capability."
        />
      </WorkbenchState>
    );
  if (uploads === null)
    return (
      <WorkbenchState
        title={
          <FormattedMessage
            id="defenseFactory.reportUpload.unsupported"
            defaultMessage="Report upload isn’t available in this app"
            description="The current host does not support private report file transfer."
          />
        }
      >
        <FormattedMessage
          id="defenseFactory.reportUpload.unsupportedDescription"
          defaultMessage="You can still view your saved imported findings."
          description="Explain the available read-only path when the host cannot transfer report files."
        />
      </WorkbenchState>
    );

  const metadata =
    state.status === "saved"
      ? state.file
      : "selection" in state
        ? state.selection.params
        : null;
  const retry =
    state.status === "failed" &&
    Boolean(state.selection.action) &&
    (canResume(state.code) || needsNewAction(state.code));

  const fileMetadata = metadata && (
    <p className="mt-1 break-words text-secondary">
      <FormattedMessage
        id="defenseFactory.reportUpload.metadata"
        defaultMessage="{size} bytes · {contentType}"
        description="Selected report size and browser-reported media type."
        values={{
          size: <FormattedNumber value={metadata.sizeBytes} />,
          contentType: metadata.contentType,
        }}
      />
    </p>
  );
  const chooseReport = canUpload && (
    <WorkbenchButton
      color={metadata ? "ghostSecondary" : "primary"}
      onClick={() => input.current?.click()}
    >
      {metadata ? (
        <FormattedMessage
          id="defenseFactory.reportUpload.replace"
          defaultMessage="Replace file"
        />
      ) : (
        <FormattedMessage
          id="defenseFactory.reportUpload.choose"
          defaultMessage="Choose report"
          description="Open the native file chooser, replacing any current upload selection."
        />
      )}
    </WorkbenchButton>
  );

  return (
    <section className="min-w-0 space-y-3">
      {state.status === "saved" && (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="break-words text-base font-semibold [overflow-wrap:anywhere]">
              {state.file.fileName}
            </h3>
            <p role="status" className="text-sm text-secondary">
              <FormattedMessage
                id="defenseFactory.reportUpload.originalSaved"
                defaultMessage="Original file saved privately"
                description="The original report file has been saved privately."
              />
            </p>
          </div>
          {chooseReport}
        </div>
      )}
      <label className="sr-only" htmlFor={inputId}>
        <FormattedMessage
          id="defenseFactory.reportUpload.fileLabel"
          defaultMessage="Report file"
          description="Accessible label for the native report file chooser."
        />
      </label>
      <input
        ref={input}
        id={inputId}
        type="file"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file) return;
          clearSelection();
          const params = defenseFactoryImportFileSchema.safeParse({
            purpose: "report",
            fileName: file.name,
            contentType: file.type || "application/octet-stream",
            sizeBytes: file.size,
          });
          if (!params.success) {
            update({ status: "invalid" });
            return;
          }
          const selection = { file, params: params.data, uploads };
          active.current = selection;
          update({ status: "selected", selection });
        }}
      />
      {metadata && state.status !== "saved" && (
        <div className="min-w-0 text-sm">
          <p className="font-medium break-words">{metadata.fileName}</p>
          {fileMetadata}
        </div>
      )}
      {state.status === "invalid" && (
        <WorkbenchState variant="inline" tone="danger">
          <FormattedMessage
            id="defenseFactory.reportUpload.invalid"
            defaultMessage="Choose a non-empty report within the size limit, with a valid file name and media type."
            description="Selected file metadata failed the host's shared validation schema."
          />
        </WorkbenchState>
      )}
      {state.status === "uploading" && (
        <WorkbenchState variant="inline" loading>
          <FormattedMessage
            id="defenseFactory.reportUpload.uploading"
            defaultMessage="Uploading report…"
            description="Indeterminate report upload progress, including host preparation."
          />
        </WorkbenchState>
      )}
      {state.status === "failed" && (
        <WorkbenchState variant="inline" tone="danger">
          {state.selection.action ? (
            <UploadFailure code={state.code} />
          ) : (
            <FormattedMessage
              id="defenseFactory.reportUpload.preparationFailed"
              defaultMessage="The report couldn’t be prepared for upload. Choose the report again."
              description="No upload action was created, so choose a file before trying again."
            />
          )}
        </WorkbenchState>
      )}
      {state.status === "saved" && (
        <details className="space-y-2 text-sm">
          <summary className="cursor-pointer font-medium">
            <FormattedMessage
              id="defenseFactory.reportUpload.fileDetails"
              defaultMessage="File details"
              description="Show the saved file’s metadata and controls."
            />
          </summary>
          {sourceDetails}
          {fileMetadata}
          <p>
            {state.file.expiresAt !== null && (
              <FormattedMessage
                id="defenseFactory.reportUpload.expiry"
                defaultMessage="Original report available until {expiry}"
                description="The saved original has a server-provided retention deadline, independent of report processing."
                values={{
                  expiry: (
                    <DateTime
                      value={new Date(
                        state.file.expiresAt * 1000,
                      ).toISOString()}
                    />
                  ),
                }}
              />
            )}
          </p>
          <p className="break-all text-secondary">
            <FormattedMessage
              id="defenseFactory.reportUpload.fileId"
              defaultMessage="File ID: {id}"
              values={{ id: state.file.id }}
            />
          </p>
          <div className="flex flex-wrap gap-2">
            <WorkbenchButton
              color="outlineSurface"
              disabled={downloading}
              onClick={() => {
                setDownloading(true);
                setDownloadError(false);
                void uploads
                  .downloadOriginal(state.file.id)
                  .catch(() => setDownloadError(true))
                  .finally(() => setDownloading(false));
              }}
            >
              <FormattedMessage
                id="defenseFactory.reportUpload.downloadOriginal"
                defaultMessage="Download original"
                description="Download the reauthorized and checksum-verified original private report."
              />
            </WorkbenchButton>
          </div>
          {downloadError && (
            <WorkbenchState tone="danger">
              <FormattedMessage
                id="defenseFactory.reportUpload.downloadError"
                defaultMessage="Couldn’t download the original report. Try again."
                description="Original report download failed; no unverified bytes were offered."
              />
            </WorkbenchState>
          )}
        </details>
      )}
      {state.status !== "saved" && (
        <div className="flex flex-wrap gap-2">
          {chooseReport}
          {canUpload && (state.status === "selected" || retry) && (
            <WorkbenchButton onClick={() => void upload()}>
              {retry ? (
                <FormattedMessage
                  id="defenseFactory.reportUpload.retry"
                  defaultMessage="Try again"
                  description="Try uploading the selected report again."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.reportUpload.submit"
                  defaultMessage="Upload report"
                  description="Explicitly start uploading the selected report."
                />
              )}
            </WorkbenchButton>
          )}
          {"selection" in state && (
            <WorkbenchButton color="ghost" onClick={clearSelection}>
              <FormattedMessage
                id="defenseFactory.reportUpload.cancel"
                defaultMessage="Cancel"
                description="Dispose the current upload action and clear its file selection."
              />
            </WorkbenchButton>
          )}
        </div>
      )}
    </section>
  );
}
