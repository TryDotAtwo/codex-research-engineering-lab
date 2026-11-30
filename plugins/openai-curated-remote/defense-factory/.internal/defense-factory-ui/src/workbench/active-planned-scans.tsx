import { useMutation } from "@tanstack/react-query";
import { FormattedMessage, useIntl } from "react-intl";

import { statusLabel } from "../labels";
import { useMonitoringActions } from "../monitoring-actions";
import {
  monitoringStatus,
  type MonitoringConfiguration,
} from "../monitoring-status-model";
import { RepositoryScopeLabel } from "../repository-path";
import { WorkflowScheduleListState } from "../workflow-schedule-list";
import {
  useRepositoryScheduleSettings,
  WorkflowScheduleSettingsRow,
} from "../workflow-schedule-settings";
import { PlannedScanRow } from "./planned-scan-row";

export function ActivePlannedScans({
  repoId,
  monitoring,
  canEditMonitoring,
  onOpenMonitoringSettings,
}: {
  repoId: string;
  monitoring?: MonitoringConfiguration;
  canEditMonitoring: boolean;
  onOpenMonitoringSettings?: () => void;
}) {
  const intl = useIntl();
  const { query, schedules, setNotice, notice } =
    useRepositoryScheduleSettings(repoId);
  const { update, remove } = useMonitoringActions(repoId);
  const configuration =
    canEditMonitoring && monitoring && "version" in monitoring
      ? monitoring
      : undefined;
  const continuousChange = useMutation({
    mutationFn: (change: () => Promise<unknown>) => change(),
  });
  if (!query.enabled) return null;
  const continuousState = monitoringStatus(monitoring)?.state;
  const disabled =
    configuration && "state" in configuration.scan_input
      ? configuration.scan_input.state === "disabled"
      : continuousState === "disabled";
  if (query.isSuccess && !schedules.length && !continuousState) return null;
  return (
    <section
      className="flex min-w-0 flex-col gap-2"
      aria-labelledby="active-planned-scans-heading"
    >
      <h2
        id="active-planned-scans-heading"
        className="text-token-text-primary text-lg leading-[19px] font-semibold"
      >
        <FormattedMessage
          id="codexSecurity.plannedScans.heading"
          defaultMessage="Recurring scans"
          description="Heading above recurring scans and continuous monitoring in the repository overview."
        />
      </h2>
      {notice}
      {(query.isPending || query.isError) && (
        <WorkflowScheduleListState
          isLoading={query.isPending}
          unavailable={query.isError}
          onRetry={() => {
            if (!query.isFetching) void query.refetch();
          }}
        />
      )}
      {(schedules.length > 0 || continuousState) && (
        <ul className="border-token-border-medium divide-token-border-light divide-y overflow-hidden rounded-[12px] border">
          {schedules.map((schedule) => (
            <WorkflowScheduleSettingsRow
              key={[...query.queryKey, schedule.schedule_id].join(":")}
              schedule={schedule}
              query={query}
              onError={setNotice}
              overview
            />
          ))}
          {continuousState && (
            <PlannedScanRow
              key={repoId}
              title={statusLabel(intl, "continuous_scan")}
              detail={
                <>
                  <FormattedMessage
                    id="codexSecurity.plannedScans.newCommits"
                    defaultMessage="New commits"
                    description="Trigger for continuous repository monitoring."
                  />
                  {" · "}
                  <RepositoryScopeLabel compact />
                </>
              }
              state={continuousState}
              busy={continuousChange.isPending}
              actions={
                onOpenMonitoringSettings && {
                  toggleLabel: (
                    <FormattedMessage
                      id="codexSecurity.plannedScans.toggleContinuous"
                      defaultMessage="{disabled, select, true {Enable} other {Disable}}"
                      description="Turns continuous monitoring on or off for the repository."
                      values={{ disabled: String(disabled) }}
                    />
                  ),
                  onToggle: configuration
                    ? () =>
                        continuousChange.mutate(() =>
                          update(configuration, {
                            state: disabled ? "enabled" : "disabled",
                          }),
                        )
                    : undefined,
                  onEdit: onOpenMonitoringSettings,
                  readOnly: !canEditMonitoring,
                  onDelete: configuration
                    ? () => continuousChange.mutate(() => remove(configuration))
                    : undefined,
                }
              }
            >
              {continuousChange.isError && (
                <p
                  role="alert"
                  className="text-token-text-error px-4 pb-3 text-sm"
                >
                  <FormattedMessage
                    id="codexSecurity.plannedScans.continuousChangeError"
                    defaultMessage="Couldn't change continuous monitoring. Try again."
                    description="An action on the continuous monitoring configuration failed."
                  />
                </p>
              )}
            </PlannedScanRow>
          )}
        </ul>
      )}
    </section>
  );
}
