import {
  deleteWorkflowSchedule,
  replaceWorkflowScheduleCadence,
  ScheduleReplacementError,
  setWorkflowScheduleEnabled,
  useWorkflowSchedules,
  type WorkflowSchedule,
} from "./workflow-schedules";
import { WorkbenchButton as Button } from "./workbench/controls";
import { PlannedWorkflowScanRow } from "./workbench/planned-scan-row";
import { useQueryClient } from "@tanstack/react-query";
import { DefenseFactoryRequestError } from "./client";
import { useId, useRef, useState } from "react";
import { defineMessages, FormattedMessage } from "react-intl";
import { useLocation, useNavigate } from "react-router";
import {
  WorkflowScheduleList,
  WorkflowScheduleSummary,
} from "./workflow-schedule-list";

const messages = defineMessages({
  pause: {
    id: "codexSecurity.monitoring.schedule.pause.button",
    defaultMessage: "Pause",
    description:
      "Button beside one of the user's recurring scan schedules in repository monitoring settings. Prevents new scheduled runs for this schedule only; other schedules and continuous monitoring are unaffected.",
  },
  resume: {
    id: "codexSecurity.monitoring.schedule.resume.button",
    defaultMessage: "Resume",
    description:
      "Button that resumes a paused recurring scan schedule or retries activation of the same schedule when the scheduler is unavailable.",
  },
  edit: {
    id: "codexSecurity.monitoring.schedule.edit.button",
    defaultMessage: "Change cadence",
    description:
      "Button in repository monitoring settings that opens cron expression and time zone fields for one recurring scan schedule. Saving replaces the immutable schedule; scan inputs and other schedules remain unchanged.",
  },
  remove: {
    id: "codexSecurity.monitoring.schedule.delete.button",
    defaultMessage: "Delete schedule",
    description:
      "Destructive button in repository monitoring settings. First opens confirmation, then deletes only the selected recurring scan schedule. Continuous monitoring and other schedules are not deleted.",
  },
  cancel: {
    id: "codexSecurity.monitoring.schedule.cancel.button",
    defaultMessage: "Cancel",
    description:
      "Button within an individual recurring scan schedule's cadence editor or delete confirmation. Discards the local edit or closes confirmation without changing saved schedules.",
  },
  save: {
    id: "codexSecurity.monitoring.schedule.replace.button",
    defaultMessage: "Save cadence",
    description:
      "Confirmation button for changing a recurring repository scan's cron expression and time zone. Creates a paused replacement, deletes the old schedule with a revision check, and resumes the replacement if the old schedule was enabled.",
  },
  conflict: {
    id: "codexSecurity.monitoring.schedule.conflict.error",
    defaultMessage:
      "This schedule changed elsewhere. Reload its settings before trying again.",
    description:
      "Error in repository monitoring settings after a revision conflict or a deleted schedule. The user's stale pause, resume, or delete request must not overwrite newer changes.",
  },
  invalid: {
    id: "codexSecurity.monitoring.schedule.invalid.error",
    defaultMessage:
      "Check the five-field cron expression and IANA time zone, then try again.",
    description:
      "Validation error in a recurring scan's cadence editor when the API rejects its cron expression or time zone. The server, not a separate browser cron parser, validates Temporal-compatible syntax.",
  },
  failed: {
    id: "codexSecurity.monitoring.schedule.change.error",
    defaultMessage:
      "The change could not be confirmed. Reload scheduled scans to check their current state before trying again.",
    description:
      "Error after a recurring schedule operation fails or its response is lost. Avoid promising that no write happened; the user should reload the authoritative schedule list before retrying.",
  },
  replacementDelete: {
    id: "codexSecurity.monitoring.schedule.replacement.delete.error",
    defaultMessage:
      "A paused replacement was created, but deletion of the old schedule could not be confirmed. Reload the list and check both schedules before resuming either one.",
    description:
      "Partial failure during a cadence edit in repository monitoring settings: creating a paused replacement succeeded, but deleting the old schedule failed or its response was lost. The old schedule may still be enabled; do not imply rollback or encourage enabling a duplicate.",
  },
  replacementResume: {
    id: "codexSecurity.monitoring.schedule.replacement.resume.error",
    defaultMessage:
      "The old schedule was replaced, but resuming the new schedule could not be confirmed. Reload the list to check its state.",
    description:
      "Partial failure after changing a recurring scan's cadence: the old schedule was deleted, but enabling its replacement failed or its response was lost. The replacement may be paused or enabled, so verify rather than claiming rollback.",
  },
});

export const WorkflowScheduleSettingsRow = ({
  schedule,
  query,
  onError,
  overview = false,
}: {
  overview?: boolean;
  schedule: WorkflowSchedule;
  query: ReturnType<typeof useWorkflowSchedules>;
  onError: (message: keyof typeof messages | null) => void;
}) => {
  const client = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const cronId = useId();
  const timezoneId = useId();
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [target, setTarget] = useState(schedule);
  const [cron, setCron] = useState(
    schedule.configuration.cadence.cron_expression,
  );
  const [timezone, setTimezone] = useState(
    schedule.configuration.cadence.timezone ?? "UTC",
  );
  const [busy, setBusy] = useState(false);
  const syncing = schedule.sync_status === "pending" && !schedule.error;
  const inFlight = useRef(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const needsReactivation =
    schedule.enabled && schedule.error === "sync_unavailable";
  const showPause = schedule.enabled && !needsReactivation;

  const change = async (
    action: "toggle" | "reactivate" | "delete" | "replace",
    selectedSchedule = schedule,
  ) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    onError(null);
    const { queryKey, assertCurrentScope } = query;
    try {
      assertCurrentScope();
      await client.cancelQueries({ queryKey });
      assertCurrentScope();
      let updated: WorkflowSchedule | undefined;
      if (action === "toggle" || action === "reactivate") {
        updated = await setWorkflowScheduleEnabled(
          selectedSchedule,
          action === "reactivate" || !selectedSchedule.enabled,
        );
      } else if (action === "delete") {
        await deleteWorkflowSchedule(selectedSchedule);
      } else {
        updated = await replaceWorkflowScheduleCadence(
          selectedSchedule,
          { cron_expression: cron.trim(), timezone: timezone.trim() },
          idempotencyKey,
          assertCurrentScope,
          (replacement) =>
            client.setQueryData<WorkflowSchedule[]>(queryKey, (previous) => [
              ...(previous ?? []).filter(
                (item) => item.schedule_id !== replacement.schedule_id,
              ),
              replacement,
            ]),
        );
      }
      client.setQueryData<WorkflowSchedule[]>(queryKey, (previous) => {
        if (!previous) return previous;
        const removedId = selectedSchedule.schedule_id;
        const remaining = previous.filter(
          (item) =>
            item.schedule_id !== removedId &&
            item.schedule_id !== updated?.schedule_id,
        );
        if (updated) {
          const index = previous.findIndex(
            (item) => item.schedule_id === removedId,
          );
          remaining.splice(index < 0 ? remaining.length : index, 0, updated);
        }
        return remaining;
      });
      // Preserve the authoritative write result while list discovery catches up.
      void client.invalidateQueries({ queryKey, refetchType: "none" });
      setMode("view");
    } catch (cause) {
      const errorMessage =
        cause instanceof ScheduleReplacementError
          ? cause.stage === "delete"
            ? "replacementDelete"
            : "replacementResume"
          : cause instanceof DefenseFactoryRequestError &&
              (cause.category === "aborted" || cause.category === "not_found")
            ? "conflict"
            : action === "replace" &&
                cause instanceof DefenseFactoryRequestError &&
                cause.category === "invalid_argument"
              ? "invalid"
              : "failed";
      onError(errorMessage);
      if (cause instanceof ScheduleReplacementError) setMode("view");
      void client.invalidateQueries({ queryKey });
    }
    inFlight.current = false;
    setBusy(false);
  };

  const open = (nextMode: "edit" | "delete") => {
    setTarget(schedule);
    if (nextMode === "edit") {
      setCron(schedule.configuration.cadence.cron_expression);
      setTimezone(schedule.configuration.cadence.timezone ?? "UTC");
      setIdempotencyKey(crypto.randomUUID());
    }
    setMode(nextMode);
  };

  const toggle = () => void change(needsReactivation ? "reactivate" : "toggle");
  const toggleLabel = (
    <FormattedMessage {...messages[showPause ? "pause" : "resume"]} />
  );
  const deleteConfirmation =
    mode === "delete" ? (
      <div className="space-y-3">
        <p>
          <FormattedMessage
            id="codexSecurity.monitoring.schedule.delete.confirmation"
            defaultMessage="Delete this schedule? Runs already accepted will continue. Other schedules and continuous monitoring will not change."
            description="Confirmation text before deleting one recurring scan schedule in repository monitoring settings. Deletion prevents future admissions but does not cancel already accepted scans, remove other schedules, or disable commit-triggered monitoring."
          />
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            color="danger"
            size="compact"
            disabled={busy}
            loading={busy}
            onClick={() => void change("delete", target)}
          >
            <FormattedMessage {...messages.remove} />
          </Button>
          <Button
            type="button"
            color="outlineSurface"
            size="compact"
            disabled={busy}
            onClick={() => setMode("view")}
          >
            <FormattedMessage {...messages.cancel} />
          </Button>
        </div>
      </div>
    ) : null;

  if (overview) {
    return (
      <PlannedWorkflowScanRow
        schedule={schedule}
        busy={busy}
        actions={{
          toggleLabel,
          onToggle: toggle,
          editDisabled: syncing,
          onEdit: () =>
            void navigate(
              `/scans/new?${new URLSearchParams({ edit_schedule: schedule.schedule_id })}`,
              { state: { backgroundLocation: location } },
            ),
          onDelete: () => void change("delete"),
        }}
      />
    );
  }

  return (
    <WorkflowScheduleSummary schedule={schedule}>
      {mode === "edit" ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (cron.trim() && timezone.trim()) void change("replace", target);
          }}
        >
          <p className="text-token-text-secondary text-sm">
            <FormattedMessage
              id="codexSecurity.monitoring.schedule.replace.description"
              defaultMessage="Saving replaces this schedule and preserves its scan settings. Runs already accepted are not canceled. Other schedules and continuous monitoring are unchanged."
              description="Explanation in the recurring scan cadence editor under repository monitoring settings. The backend makes configuration immutable, so editing creates a replacement; existing accepted scans continue and other monitoring is not affected."
            />
          </p>
          <label className="block space-y-1" htmlFor={cronId}>
            <span>
              <FormattedMessage
                id="codexSecurity.monitoring.schedule.cron.label"
                defaultMessage="Cron expression (five fields)"
                description="Label for the recurring scan cadence field in repository monitoring settings. Uses five standard cron fields: minute, hour, day of month, month, day of week. The expression itself is not translated."
              />
            </span>
            <input
              id={cronId}
              name="cronExpression"
              className="border-token-border-light bg-token-bg-primary w-full rounded-lg border p-2 font-mono"
              value={cron}
              disabled={busy}
              onChange={(event) => setCron(event.target.value)}
            />
          </label>
          <label className="block space-y-1" htmlFor={timezoneId}>
            <span>
              <FormattedMessage
                id="codexSecurity.monitoring.schedule.timezone.input.label"
                defaultMessage="Time zone (IANA)"
                description="Label for the recurring scan time zone text field in repository monitoring settings. Users enter a technical IANA identifier such as America/Los_Angeles or UTC, not a translated city name."
              />
            </span>
            <input
              id={timezoneId}
              name="timezone"
              className="border-token-border-light bg-token-bg-primary w-full rounded-lg border p-2"
              value={timezone}
              disabled={busy}
              onChange={(event) => setTimezone(event.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <Button
              type="submit"
              color="primary"
              size="compact"
              disabled={busy || !cron.trim() || !timezone.trim()}
              loading={busy}
            >
              <FormattedMessage {...messages.save} />
            </Button>
            <Button
              type="button"
              color="outlineSurface"
              size="compact"
              disabled={busy}
              onClick={() => setMode("view")}
            >
              <FormattedMessage {...messages.cancel} />
            </Button>
          </div>
        </form>
      ) : (
        (deleteConfirmation ?? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              color={needsReactivation ? "primary" : "outlineSurface"}
              size="compact"
              disabled={busy}
              loading={busy}
              onClick={toggle}
            >
              {toggleLabel}
            </Button>
            <Button
              type="button"
              color="outlineSurface"
              size="compact"
              disabled={busy || syncing}
              onClick={() => open("edit")}
            >
              <FormattedMessage {...messages.edit} />
            </Button>
            <Button
              type="button"
              color="outlineSurface"
              size="compact"
              disabled={busy}
              onClick={() => open("delete")}
            >
              <FormattedMessage {...messages.remove} />
            </Button>
          </div>
        ))
      )}
    </WorkflowScheduleSummary>
  );
};

export function useRepositoryScheduleSettings(repoId: string) {
  const query = useWorkflowSchedules();
  const [notice, setNotice] = useState<keyof typeof messages | null>(null);
  const schedules = query.isError
    ? []
    : (query.data ?? []).filter(
        (schedule) => schedule.configuration.repo_id === repoId,
      );
  return {
    query,
    schedules,
    setNotice,
    notice: notice ? (
      <p role="alert">
        <FormattedMessage {...messages[notice]} />
      </p>
    ) : null,
  };
}

export const WorkflowScheduleSettings = ({ repoId }: { repoId: string }) => {
  const { query, schedules, setNotice, notice } =
    useRepositoryScheduleSettings(repoId);
  if (!query.enabled) return null;
  return (
    <div className="space-y-3">
      <p className="text-token-text-secondary text-sm">
        <FormattedMessage
          id="codexSecurity.monitoring.schedule.settings.immediate.description"
          defaultMessage="Schedule changes apply immediately and do not change continuous monitoring."
          description="Notice above personal recurring schedules in the repository monitoring drawer. Each schedule has its own immediate pause, resume, cadence-save, and delete actions; the drawer footer saves only the separate continuous monitoring form."
        />
      </p>
      {notice}
      <WorkflowScheduleList
        schedules={schedules}
        isLoading={query.isPending}
        unavailable={query.isError}
        onRetry={() => {
          if (!query.isFetching) void query.refetch();
        }}
        renderSchedule={(schedule) => (
          <WorkflowScheduleSettingsRow
            key={[...query.queryKey, schedule.schedule_id].join(":")}
            schedule={schedule}
            query={query}
            onError={setNotice}
          />
        )}
      />
    </div>
  );
};
