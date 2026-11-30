import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import { getImportUploads } from "./client";
import type { PrivateImportIdentity } from "./private-import-scope";
import { ReportRowDecision } from "./report-row-decision";
import { WorkbenchButton } from "./workbench/controls";

async function loadAttempts(
  jobId: string,
  index: number,
  contextVersion: string,
  page?: string,
) {
  const host = await getImportUploads();
  if (!host) throw new Error("Import history unavailable");
  try {
    const context = await host.getContext();
    if (
      !context.can_read ||
      context.context_version !== contextVersion ||
      context.nativeRowAssessmentHistoryVersion !== 1 ||
      !host.listJobResultAssessments
    )
      throw new Error("Import context changed");
    const result = await host.listJobResultAssessments(
      jobId,
      index,
      { limit: 10, page },
      contextVersion,
    );
    if (result.status !== "ok" || result.page.record_index !== index)
      throw new Error("Assessment history is unavailable");
    return result.page;
  } finally {
    await host.cancel().catch(() => {});
  }
}

export function ReportAttemptHistory({
  scope,
  jobId,
  index,
  contextVersion,
}: {
  scope: PrivateImportIdentity;
  jobId: string;
  index: number;
  contextVersion: string;
}) {
  const [open, setOpen] = useState(false);
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages.at(-1);
  const request = useQuery({
    queryKey: [
      "private-import-row-attempts",
      scope,
      contextVersion,
      jobId,
      index,
      cursor,
    ],
    enabled: open,
    queryFn: () => loadAttempts(jobId, index, contextVersion, cursor),
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const history =
    open && request.isFetchedAfterMount && !request.isFetching && !request.error
      ? request.data
      : undefined;
  const next = history?.next;
  return (
    <div>
      <WorkbenchButton
        color="ghost"
        size="compact"
        aria-expanded={open}
        onClick={() => {
          setPages([]);
          setOpen(!open);
        }}
      >
        <FormattedMessage
          id="defenseFactory.activity.attemptHistory"
          defaultMessage="Assessment history for row {row}"
          values={{ row: index + 1 }}
        />
      </WorkbenchButton>
      {open &&
        (request.error ? (
          <p role="status">
            <FormattedMessage
              id="defenseFactory.activity.historyUnavailable"
              defaultMessage="This row’s assessment history could not be opened. Refresh the run to check your current access."
            />
          </p>
        ) : !history ? (
          <p role="status">
            <FormattedMessage
              id="defenseFactory.activity.loadingHistory"
              defaultMessage="Loading assessment history…"
            />
          </p>
        ) : (
          <>
            <p>
              <FormattedMessage
                id="defenseFactory.activity.historyOrder"
                defaultMessage="Accepted attempts, newest first"
              />
            </p>
            {!history.data.length && !cursor && !history.next && (
              <p>
                <FormattedMessage
                  id="defenseFactory.activity.emptyHistory"
                  defaultMessage="No accepted assessment attempts for this row."
                />
              </p>
            )}
            <ol className="space-y-2">
              {history.data.map((item, i) => (
                <li key={item.assessment?.id ?? i}>
                  {item.state === "available" && item.assessment ? (
                    <ReportRowDecision
                      historical
                      row={{
                        imported_finding_id:
                          item.assessment.imported_finding_id,
                        assessment: item.assessment,
                        canonical_finding_id: null,
                      }}
                    />
                  ) : item.state === "no_result" ? (
                    <FormattedMessage
                      id="defenseFactory.activity.historyPending"
                      defaultMessage="Assessment requested. A result is not available."
                    />
                  ) : (
                    <FormattedMessage
                      id="defenseFactory.activity.attemptUnavailable"
                      defaultMessage="This accepted attempt cannot be read in the current context."
                    />
                  )}
                </li>
              ))}
            </ol>
            {cursor && (
              <WorkbenchButton
                color="ghost"
                size="compact"
                onClick={() => setPages((p) => p.slice(0, -1))}
              >
                <FormattedMessage
                  id="defenseFactory.activity.newerAttempts"
                  defaultMessage="Newer attempts"
                />
              </WorkbenchButton>
            )}
            {next && (
              <WorkbenchButton
                color="ghost"
                size="compact"
                onClick={() => setPages((p) => [...p, next])}
              >
                <FormattedMessage
                  id="defenseFactory.activity.olderAttempts"
                  defaultMessage="Older attempts"
                />
              </WorkbenchButton>
            )}
          </>
        ))}
    </div>
  );
}
