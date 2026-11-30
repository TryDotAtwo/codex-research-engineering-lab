import type { components } from "@oai/aardvark-client/components";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useCloud } from "./app-context";
import { securityClient, DefenseFactoryRequestError } from "./client";
import { confirmedScheduleEnabled } from "./workflow-monitoring-state";

type ScheduleResponse = components["schemas"]["ScheduleResponse"];
export type WorkflowSchedule = ScheduleResponse & {
  displayedEnabled?: boolean;
};
type ScheduleCreateRequest = components["schemas"]["ScheduleCreateRequest"];

export function useWorkflowScheduleScope() {
  const cloud = useCloud();
  const identity = cloud.identity;
  const enabled =
    cloud.workflowSchedulingEnabled === true && Boolean(identity?.userId);
  const queryKey = [
    "workflow-schedules",
    identity?.accountId,
    identity?.workspaceId,
    identity?.userId,
  ] as const;
  const scope = JSON.stringify([queryKey, enabled]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const assertCurrentScope = () => {
    if (!mounted.current || currentScope.current !== scope)
      throw new Error(
        "The active account changed. Reload schedules before continuing.",
      );
  };
  return { enabled, queryKey, assertCurrentScope };
}

export function useWorkflowSchedules(requested = true) {
  const cache = useQueryClient();
  const scope = useWorkflowScheduleScope();
  const { queryKey, assertCurrentScope } = scope;
  const enabled = requested && scope.enabled;
  const query = useQuery({
    queryKey,
    enabled,
    queryFn: async ({ signal }) => {
      // A disabled catalog observer shares this query with active consumers.
      // Its query function must retain the same authorization and fetch behavior.
      if (!scope.enabled) return [];
      const currentSchedules = () =>
        cache.getQueryData<WorkflowSchedule[]>(queryKey) ?? [];
      const schedules = await listWorkflowSchedules(
        signal,
        assertCurrentScope,
        currentSchedules().map((item) => item.schedule_id),
      );
      // A pause or resume may have advanced the revision while the poll was in flight.
      const previous = new Map(
        currentSchedules().map((item) => [item.schedule_id, item]),
      );
      return schedules.map((item) =>
        reconcileSchedule(item, previous.get(item.schedule_id)),
      );
    },
    retry: false,
    staleTime: 15_000,
    refetchOnMount: "always",
    refetchInterval: (query) =>
      query.state.data?.some((item) => item.sync_status === "pending")
        ? 3_000
        : query.state.data?.some((item) => item.enabled)
          ? 30_000
          : false,
  });
  return {
    ...query,
    // A disabled query can retain cached results. Do not show those as live schedules.
    data: enabled ? query.data : [],
    isPending: enabled && query.isPending,
    isError: enabled && query.isError,
    enabled,
    queryKey,
    assertCurrentScope,
  };
}

// The API reports the requested setting before the scheduler applies it.
function reconcileSchedule(
  next: ScheduleResponse,
  previous?: WorkflowSchedule,
): WorkflowSchedule {
  if (!previous) return next;
  if (next.revision < previous.revision) return previous;
  return next.sync_status === "pending" && !next.error
    ? {
        ...next,
        displayedEnabled: confirmedScheduleEnabled(previous),
      }
    : next;
}

// Listing is owner-scoped, not repository-scoped. Read every page before
// classifying a repository as unmonitored or showing an empty settings list.
export async function listWorkflowSchedules(
  signal?: AbortSignal,
  assertCurrentScope: () => void = () => {},
  knownScheduleIds: string[] = [],
) {
  const schedules: WorkflowSchedule[] = [];
  let cursor: string | undefined;
  do {
    signal?.throwIfAborted();
    assertCurrentScope();
    const page = await securityClient.request({
      operation: "workflow_schedule_list",
      parameters: { query: { limit: 100, cursor } },
    });
    schedules.push(...page.schedules);
    cursor = page.next_cursor ?? undefined;
  } while (cursor);
  // Discovery is eventually consistent. Direct reads keep a just-created
  // replacement visible until its index entry arrives, and confirm deletions.
  const discoveredIds = new Set(
    schedules.map((schedule) => schedule.schedule_id),
  );
  for (const scheduleId of knownScheduleIds) {
    if (discoveredIds.has(scheduleId)) continue;
    signal?.throwIfAborted();
    assertCurrentScope();
    try {
      schedules.push(
        await securityClient.request({
          operation: "workflow_schedule_get",
          parameters: { path: { schedule_id: scheduleId } },
        }),
      );
    } catch (error) {
      if (!(
        error instanceof DefenseFactoryRequestError &&
        error.category === "not_found"
      ))
        throw error;
    }
  }
  assertCurrentScope();
  return schedules;
}

export async function setWorkflowScheduleEnabled(
  schedule: WorkflowSchedule,
  enabled: boolean,
) {
  const updated = await securityClient.request({
    operation: "workflow_schedule_update",
    parameters: { path: { schedule_id: schedule.schedule_id } },
    requestBody: { enabled, expected_revision: schedule.revision },
  });
  return reconcileSchedule(updated, schedule);
}

export function deleteWorkflowSchedule(schedule: WorkflowSchedule) {
  return securityClient.request({
    operation: "workflow_schedule_delete",
    parameters: {
      path: { schedule_id: schedule.schedule_id },
      query: { expected_revision: schedule.revision },
    },
  });
}

export class ScheduleReplacementError extends Error {
  constructor(
    public readonly stage: "delete" | "resume",
    public readonly replacement: WorkflowSchedule,
    cause: unknown,
  ) {
    super("Schedule replacement was only partially completed", { cause });
  }
}

export function replaceWorkflowScheduleCadence(
  schedule: WorkflowSchedule,
  cadence: WorkflowSchedule["configuration"]["cadence"],
  idempotencyKey: string,
  assertCurrentScope: () => void,
  onReplacement: (schedule: WorkflowSchedule) => void,
) {
  const configuration = schedule.configuration;
  return replaceWorkflowSchedule(
    schedule,
    {
      workflow_id: configuration.workflow_id,
      repo_id: configuration.repo_id,
      repo_connector_id: configuration.repo_connector_id,
      environment_id: configuration.environment_id,
      steps: configuration.steps ?? {},
      ...(configuration.scope ? { scope: configuration.scope } : {}),
      ...cadence,
    },
    idempotencyKey,
    assertCurrentScope,
    onReplacement,
  );
}

// The API's configuration is immutable. Keep the replacement paused until
// revision-checked deletion succeeds, so editing cannot enable both schedules.
export async function replaceWorkflowSchedule(
  schedule: WorkflowSchedule,
  configuration: Omit<ScheduleCreateRequest, "enabled" | "idempotency_key">,
  idempotencyKey: string,
  assertCurrentScope: () => void,
  onReplacement: (schedule: WorkflowSchedule) => void,
  editConflicts?: { current: number },
) {
  const createPaused = () => {
    assertCurrentScope();
    return securityClient.request({
      operation: "workflow_schedule_create",
      requestBody: {
        ...configuration,
        enabled: false,
        idempotency_key: editConflicts?.current
          ? `${idempotencyKey}:${editConflicts.current}`
          : idempotencyKey,
      },
    });
  };
  const replacement = await createPaused().catch((error: unknown) => {
    if (
      !editConflicts ||
      !(error instanceof DefenseFactoryRequestError) ||
      (error.status !== undefined
        ? error.status !== 409
        : error.category !== "aborted")
    )
      throw error;
    // A deleted replacement reserves its key. Advance only on a rejected
    // create, and try at most one more key per submission. Reopening the
    // drawer replays the same sequence, including after a lost response.
    editConflicts.current++;
    return createPaused();
  });
  onReplacement(replacement);
  try {
    assertCurrentScope();
    await deleteWorkflowSchedule(schedule);
  } catch (cause) {
    throw new ScheduleReplacementError("delete", replacement, cause);
  }
  if (!schedule.enabled) return replacement;
  try {
    assertCurrentScope();
    return await setWorkflowScheduleEnabled(replacement, true);
  } catch (cause) {
    throw new ScheduleReplacementError("resume", replacement, cause);
  }
}
