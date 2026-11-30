import type { DefenseFactoryImportJobResult } from "@oai/first-party-plugin-bridge/defense-factory";
import type {
  DefenseFactoryImportContext,
  DefenseFactoryImportFiles,
} from "./native-imports";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FormattedMessage } from "react-intl";
import { DefenseFactoryRequestError, getImportUploads } from "./client";
import type { PrivateImportIdentity } from "./private-import-scope";
import { ReportTargetGroupReview } from "./report-target-group-review";
import { WorkbenchButton } from "./workbench/controls";

type Job = Extract<DefenseFactoryImportJobResult, { status: "ok" }>["job"];

async function withGroupHost<T>(
  operation: (host: DefenseFactoryImportFiles) => Promise<T>,
) {
  const host = await getImportUploads();
  if (!host) throw new Error("Target groups unavailable");
  try {
    return await operation(host);
  } finally {
    await host.cancel().catch(() => {});
  }
}

type GroupContext = Pick<
  DefenseFactoryImportContext,
  "context_version" | "can_read" | "nativeTargetGroupVersion"
>;

export function ReportImportTargetGroups({
  context,
  job,
  scope,
  recordIndex,
}: {
  recordIndex?: number;
  context: GroupContext;
  job: Pick<Job, "id" | "status">;
  scope: PrivateImportIdentity;
}) {
  if (
    !scope.workspaceId ||
    context.nativeTargetGroupVersion !== 1 ||
    !context.can_read ||
    !["completed", "failed", "cancelled"].includes(job.status)
  )
    return null;
  return (
    <GroupPicker
      key={JSON.stringify([scope, job.id, context.context_version])}
      scope={scope}
      recordIndex={recordIndex}
      jobId={job.id}
      version={context.context_version}
    />
  );
}

function GroupPicker({
  recordIndex,
  scope,
  jobId,
  version,
}: {
  recordIndex?: number;
  scope: PrivateImportIdentity;
  jobId: string;
  version: string;
}) {
  const queries = useQueryClient();
  const [groupId, setGroupId] = useState<string | null>(
    recordIndex !== undefined ? "records_0" : null,
  );
  const [revision, setRevision] = useState(0);
  const read = useQuery({
    queryKey: ["report-target-group", scope, jobId, version, groupId, revision],
    enabled: groupId !== null,
    queryFn: async () => {
      const result = await withGroupHost((files) => {
        if (!files.getTargetGroups || !groupId)
          throw new Error("Target groups unavailable");
        return files.getTargetGroups(jobId, groupId, version);
      });
      if (result.status === "failed")
        throw new DefenseFactoryRequestError(
          "Target group unavailable",
          result.code,
          result.httpStatus,
        );
      if (result.group.group_id !== groupId)
        throw new Error("Unexpected target group");
      return result.group;
    },
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  if (!groupId)
    return (
      <WorkbenchButton
        color="outlineSurface"
        onClick={() => setGroupId("records_0")}
      >
        <FormattedMessage
          id="defenseFactory.importGroup.review"
          defaultMessage="Review assessment targets"
        />
      </WorkbenchButton>
    );
  const refresh = () => setRevision((n) => n + 1);
  const group = read.data;
  if (
    group &&
    !read.isError &&
    recordIndex !== undefined &&
    !group.members.some((member) => member.record_index === recordIndex)
  ) {
    const nextGroup = group.next_group_id;
    return nextGroup && nextGroup !== groupId ? (
      <WorkbenchButton
        color="outlineSurface"
        onClick={() => setGroupId(nextGroup)}
      >
        <FormattedMessage
          id="defenseFactory.importGroup.continueToRow"
          defaultMessage="Continue to row {row}"
          values={{ row: recordIndex + 1 }}
        />
      </WorkbenchButton>
    ) : (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.importGroup.rowUnavailable"
          defaultMessage="This finding is no longer available in the report’s assessment targets."
        />
      </p>
    );
  }
  return (
    <section className="flex min-w-0 flex-col gap-3">
      {read.isPending && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.importGroup.loading"
            defaultMessage="Loading assessment targets…"
          />
        </p>
      )}
      {read.isError && (
        <>
          <p role="alert">
            <FormattedMessage
              id="defenseFactory.importGroup.unavailable"
              defaultMessage="Couldn’t load the targets for this report."
            />
          </p>
          <WorkbenchButton color="ghost" onClick={refresh}>
            <FormattedMessage
              id="defenseFactory.importGroup.refresh"
              defaultMessage="Reload targets"
            />
          </WorkbenchButton>
        </>
      )}
      {group && !read.isError && (
        <ReportTargetGroupReview
          key={JSON.stringify([groupId, group.group_version, revision])}
          group={group}
          recordIndex={recordIndex}
          contextVersion={version}
          refresh={refresh}
          next={
            group.next_group_id
              ? () => setGroupId(group.next_group_id)
              : undefined
          }
          confirm={async (request) => {
            const result = await withGroupHost((files) => {
              if (!files.confirmTargetGroup)
                throw new Error("Target confirmation unavailable");
              return files.confirmTargetGroup(jobId, group.group_id, request);
            });
            if (result.status === "failed")
              throw new DefenseFactoryRequestError(
                "Target confirmation unavailable",
                result.code,
                result.httpStatus,
              );
            void queries.invalidateQueries({
              queryKey: ["private-import-activity", scope, jobId],
            });
            void queries.invalidateQueries({
              queryKey: ["private-import-work", scope],
            });
            return result.confirmation;
          }}
        />
      )}
    </section>
  );
}
