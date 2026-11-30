import { skipToken, useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import {
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";

import type { DefenseFactoryImportJobResult } from "@oai/first-party-plugin-bridge/defense-factory";
import type {
  DefenseFactoryImportJobReadResult,
  DefenseFactoryImportJobs,
} from "./native-imports";
import type { TrackedReport } from "./pending-import-request";
import type { PrivateImportIdentity } from "./private-import-scope";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";

class JobError extends Error {
  constructor(
    readonly result: Extract<
      DefenseFactoryImportJobResult,
      { status: "failed" }
    >,
  ) {
    super(result.code);
  }
}

function receipt(
  result: DefenseFactoryImportJobReadResult,
  request: TrackedReport["request"],
  jobId?: string,
) {
  if (result.status === "failed") throw new JobError(result);
  const { job } = result;
  if (
    (jobId !== undefined && job.id !== jobId) ||
    job.request_id !== request.request_id ||
    (request.publication && !job.publication_scope_recorded) ||
    job.input.type !== "file" ||
    job.input.file_id !== request.input.file_id
  ) {
    throw new JobError({
      status: "failed",
      httpStatus: 404,
      code: "not_found",
    });
  }
  return job;
}

const outcomeMessages = defineMessages({
  created: {
    id: "defenseFactory.import.createdCount",
    defaultMessage:
      "{count, plural, one {# finding created} other {# findings created}}",
    description: "Number of findings created by this import.",
  },
  updated: {
    id: "defenseFactory.import.updatedCount",
    defaultMessage:
      "{count, plural, one {# finding updated} other {# findings updated}}",
    description: "Number of existing findings updated by this import.",
  },
  unchanged: {
    id: "defenseFactory.import.unchangedCount",
    defaultMessage:
      "{count, plural, one {# finding unchanged} other {# findings unchanged}}",
    description: "Number of findings unchanged by this import.",
  },
  error: {
    id: "defenseFactory.import.errorCount",
    defaultMessage: "{count, plural, one {# row failed} other {# rows failed}}",
    description: "Number of report rows that failed to import.",
  },
  unprocessed: {
    id: "defenseFactory.import.unprocessedCount",
    defaultMessage:
      "{count, plural, one {# row unprocessed} other {# rows unprocessed}}",
    description:
      "Number of discovered report rows that have not been processed.",
  },
});

function formatOutcomes(
  intl: IntlShape,
  counts: ReturnType<typeof receipt>["counts"],
) {
  const outcomes: string[] = [];
  let partial = false;
  for (const key of Object.keys(
    outcomeMessages,
  ) as (keyof typeof outcomeMessages)[]) {
    const count = counts[key];
    if (count === undefined) {
      partial = true;
    } else if (count > 0) {
      outcomes.push(intl.formatMessage(outcomeMessages[key], { count }));
    }
  }
  const summary = outcomes.length
    ? intl.formatList(outcomes)
    : intl.formatMessage(outcomeMessages.created, { count: counts.created });
  return partial
    ? intl.formatMessage(
        {
          id: "defenseFactory.import.partialCounts",
          defaultMessage: "{summary}. Some row counts are unavailable.",
          description:
            "An older host or receipt only reported some import outcomes.",
        },
        { summary },
      )
    : summary;
}

function retry(count: number, error: Error) {
  return (
    count < 2 &&
    (!(error instanceof JobError) ||
      error.result.httpStatus === 429 ||
      error.result.httpStatus >= 500)
  );
}

function retryDelay(count: number, error: Error) {
  return Math.max(
    5000 * (count + 1),
    error instanceof JobError ? (error.result.retryAfterMs ?? 0) : 0,
  );
}

export function ReportImportProgress({
  activityReturn,
  report,
  scope,
  jobs,
  canSubmit,
  canRead,
  onAccepted,
  startOnMount,
  originalAvailable,
  onImportAgain,
}: {
  activityReturn?: {
    importOrigin: "scans" | "settings" | "findings";
    scansReturnSearch?: string;
  };
  report: TrackedReport;
  startOnMount: boolean;
  originalAvailable: boolean;
  onImportAgain?: () => void;
  scope: PrivateImportIdentity;
  jobs: Partial<DefenseFactoryImportJobs> | null | undefined;
  canSubmit: boolean;
  canRead: boolean;
  onAccepted: (requestId: string, jobId: string) => void;
}) {
  const intl = useIntl();
  const { request, jobId } = report;
  const uncertain = useRef(!startOnMount);
  const submit = useQuery({
    queryKey: ["import-report-admission", scope, request.request_id],
    enabled: (query) =>
      startOnMount &&
      canSubmit &&
      jobId == null &&
      query.state.status !== "error",
    queryFn:
      canSubmit && jobs?.submitJob
        ? async () => receipt(await jobs.submitJob!(request), request)
        : skipToken,
    retry: false,
    staleTime: Infinity,
    retryOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  });
  useEffect(() => {
    if (!jobId && submit.data) onAccepted(request.request_id, submit.data.id);
  }, [jobId, onAccepted, request.request_id, submit.data]);
  const read = useQuery({
    queryKey: ["import-report-progress", scope, jobId],
    enabled: canRead && jobId != null,
    queryFn:
      jobId && canRead && jobs?.getJob && request.context_version
        ? async () =>
            receipt(
              await jobs.getJob!(jobId, request.context_version!),
              request,
              jobId,
            )
        : skipToken,
    retry,
    retryDelay,
    refetchInterval: ({ state }) =>
      canRead &&
      !state.error &&
      state.data &&
      ["queued", "in_progress", "cancelling"].includes(state.data.status)
        ? Math.max(1, state.data.poll_after_seconds ?? 5) * 1000
        : false,
    gcTime: 0,
  });
  const paused = jobId ? !canRead : !canSubmit;
  const job = !paused && !read.error ? (read.data ?? submit.data) : undefined;
  const error = paused ? null : jobId ? read.error : submit.error;
  const failure = error instanceof JobError ? error.result : undefined;
  const unavailable = failure?.httpStatus === 404;
  const signIn = failure?.httpStatus === 401;
  const denied = failure?.httpStatus === 403;
  const changed = failure?.code === "context_changed";
  const staleReview = failure?.code === "scanner_review_changed";
  const rejected =
    !jobId &&
    !uncertain.current &&
    !!failure &&
    [400, 403, 404, 422].includes(failure.httpStatus);
  return (
    <section
      className="rounded-xl border border-token-border-light p-4"
      aria-live="polite"
    >
      {canRead && (originalAvailable || job) && (
        <p className="font-medium">
          {report.fileName ?? request.source.provider} ·{" "}
          {request.source.source_key}
        </p>
      )}
      {error ? (
        <>
          <p>
            {unavailable ? (
              <FormattedMessage
                id="defenseFactory.import.notAvailable"
                defaultMessage="The import service couldn’t find this report or grant access to it. You can upload another report."
                description="A job create or read returned not found."
              />
            ) : staleReview ? (
              <FormattedMessage
                id="defenseFactory.import.reviewChanged"
                defaultMessage="The reviewed findings or destinations changed. Review this report again before confirming."
              />
            ) : signIn ? (
              <FormattedMessage
                id="defenseFactory.import.signInAgain"
                defaultMessage="Sign in again to retry this saved request."
                description="Job access requires a fresh session."
              />
            ) : denied ? (
              <FormattedMessage
                id="defenseFactory.import.denied"
                defaultMessage="You don’t have access to this import."
                description="Import job access was denied."
              />
            ) : changed ? (
              <FormattedMessage
                id="defenseFactory.import.changed"
                defaultMessage="Your workspace changed. Check imported findings before starting a new report."
                description="Earlier import acceptance could not be confirmed under the new context."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.import.unconfirmedProgress"
                defaultMessage="Couldn’t confirm import progress. Checking again uses the same request."
                description="Recoverable error for an existing request or job."
              />
            )}
          </p>
          <WorkbenchButton
            disabled={
              changed ||
              (staleReview && !onImportAgain) ||
              (jobId
                ? read.isFetching || !canRead
                : submit.isFetching || !canSubmit)
            }
            onClick={() => {
              if (staleReview && onImportAgain) {
                onImportAgain();
                return;
              }
              if (!jobId && !rejected) uncertain.current = true;
              void (jobId ? read : submit).refetch();
            }}
          >
            {jobId ? (
              <FormattedMessage
                id="defenseFactory.import.checkStatus"
                defaultMessage="Check status"
                description="Read the accepted job again."
              />
            ) : staleReview ? (
              <FormattedMessage
                id="defenseFactory.import.reviewAgain"
                defaultMessage="Review import again"
              />
            ) : rejected ? (
              <FormattedMessage
                id="defenseFactory.reportImport.submit"
                defaultMessage="Import report"
                description="Start processing a saved report with a verified or manually entered source."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.import.resumeRequest"
                defaultMessage="Resume import request"
                description="Reconcile the original admission request without creating another."
              />
            )}
          </WorkbenchButton>
        </>
      ) : job ? (
        <>
          <p>
            <FormattedMessage
              id="defenseFactory.import.statusWithOutcomes"
              defaultMessage="{status, select, queued {Queued} in_progress {Importing} cancelling {Cancelling} completed {Import complete} failed {Import failed} cancelled {Import cancelled} other {Checking progress}} · {outcomes}"
              description="Report job status followed by the available row outcomes."
              values={{
                status: job.status,
                outcomes: formatOutcomes(intl, job.counts),
              }}
            />
          </p>
          {job.error && <p>{job.error.message}</p>}
          {job.status === "failed" && onImportAgain && (
            <WorkbenchButton onClick={onImportAgain}>
              <FormattedMessage
                id="defenseFactory.reportImport.submit"
                defaultMessage="Import report"
                description="Start processing a saved report with a verified or manually entered source."
              />
            </WorkbenchButton>
          )}
          {canRead && job.status === "completed" && (
            <WorkbenchLink
              to={`/imports/activity/${encodeURIComponent(job.id)}`}
              className="mt-2"
              state={activityReturn}
            >
              <FormattedMessage
                id="defenseFactory.import.viewReportActivity"
                defaultMessage="View report activity"
                description="Open this report’s private activity after the import finishes."
              />
            </WorkbenchLink>
          )}
        </>
      ) : (!jobId && !canSubmit) || (jobId && !canRead) ? (
        <FormattedMessage
          id="defenseFactory.import.paused"
          defaultMessage="Import access is unavailable. This request is saved."
          description="Keep paused import available for recovery."
        />
      ) : !jobId && !startOnMount && !submit.isFetching ? (
        <WorkbenchButton onClick={() => void submit.refetch()}>
          <FormattedMessage
            id="defenseFactory.import.resumeRequest"
            defaultMessage="Resume import request"
            description="Reconcile the original admission request without creating another."
          />
        </WorkbenchButton>
      ) : (
        <FormattedMessage
          id="defenseFactory.import.starting"
          defaultMessage="Starting import…"
          description="Waiting for a report job receipt."
        />
      )}
    </section>
  );
}
