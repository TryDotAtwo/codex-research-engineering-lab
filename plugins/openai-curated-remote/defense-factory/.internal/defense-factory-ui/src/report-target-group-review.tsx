import type { DefenseFactoryImportTargetGroups } from "./native-imports";
import { useMutation } from "@tanstack/react-query";
import { useRef } from "react";
import { FormattedMessage } from "react-intl";

import { DefenseFactoryRequestError } from "./client";
import { ReportTargetGroupForm } from "./report-target-group-form";
import { WorkbenchButton } from "./workbench/controls";

type Reads = Awaited<
  ReturnType<DefenseFactoryImportTargetGroups["getTargetGroups"]>
>;
type Writes = Awaited<
  ReturnType<DefenseFactoryImportTargetGroups["confirmTargetGroup"]>
>;
type Group = Extract<Reads, { status: "ok" }>["group"];
type Request = Parameters<
  DefenseFactoryImportTargetGroups["confirmTargetGroup"]
>[2];
type Receipt = Extract<Writes, { status: "ok" }>["confirmation"];

/** Remount for a new signed-in scope, job, context version or target group. */
export function ReportTargetGroupReview({
  group,
  recordIndex,
  contextVersion,
  confirm,
  refresh,
  next,
}: {
  group: Group;
  recordIndex?: number;
  contextVersion: Request["context_version"];
  confirm: (request: Request) => Promise<Receipt>;
  refresh: () => void;
  next?: () => void;
}) {
  const inFlight = useRef(false);
  const confirmation = useMutation({
    mutationFn: async (request: Request) => {
      const receipt = await confirm(request);
      if (receipt.request_id !== request.request_id)
        throw new Error("Unexpected confirmation receipt");
      return receipt;
    },
    retry: false,
    onSettled: () => {
      inFlight.current = false;
    },
  });
  function send(request: Request) {
    if (inFlight.current) return;
    inFlight.current = true;
    confirmation.mutate(request);
  }
  const error = confirmation.error;
  const mustRefresh =
    error instanceof DefenseFactoryRequestError &&
    [401, 403, 404, 409, 412].includes(error.status ?? 0);
  return (
    <>
      {!mustRefresh && !confirmation.isSuccess && (
        <ReportTargetGroupForm
          members={group.members}
          recordIndex={recordIndex}
          next={next}
          locked={!confirmation.isIdle}
          onConfirm={(members) =>
            send({
              request_id: crypto.randomUUID(),
              context_version: contextVersion,
              group_version: group.group_version,
              members,
            })
          }
        />
      )}
      {confirmation.isPending && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.importGroup.saving"
            defaultMessage="Confirming targets…"
          />
        </p>
      )}
      {confirmation.isSuccess && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.importGroup.saved"
            defaultMessage="Targets confirmed. {count, plural, one {# row changed.} other {# rows changed.}}"
            values={{ count: confirmation.data.members.length }}
          />
        </p>
      )}
      {confirmation.isError && (
        <p role="alert">
          {mustRefresh ? (
            <FormattedMessage
              id="defenseFactory.importGroup.changed"
              defaultMessage="Access or report details changed. Reload the group to review its current targets."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.importGroup.uncertain"
              defaultMessage="Couldn’t verify the confirmation. Retry the same request to recover its result."
            />
          )}
        </p>
      )}
      {confirmation.isError && !mustRefresh && (
        <WorkbenchButton
          color="outlineSurface"
          onClick={() => send(confirmation.variables)}
        >
          <FormattedMessage
            id="defenseFactory.importGroup.retry"
            defaultMessage="Retry confirmation"
          />
        </WorkbenchButton>
      )}
      {next && confirmation.isSuccess && (
        <WorkbenchButton color="ghost" onClick={next}>
          <FormattedMessage
            id="defenseFactory.importGroup.next"
            defaultMessage="Next group"
          />
        </WorkbenchButton>
      )}
      {(mustRefresh || confirmation.isSuccess) && (
        <WorkbenchButton color="ghost" onClick={refresh}>
          <FormattedMessage
            id="defenseFactory.importGroup.refresh"
            defaultMessage="Reload targets"
          />
        </WorkbenchButton>
      )}
    </>
  );
}
