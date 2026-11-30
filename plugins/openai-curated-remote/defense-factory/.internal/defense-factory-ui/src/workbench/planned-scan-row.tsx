import { DotsHorizontal } from "@oai/ds/icons/dots-horizontal";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import { Menu } from "@oai/ds/ui/menu";
import { Modal } from "@oai/ds/ui/modal";
import { useRef, useState, type ReactNode } from "react";
import { FormattedMessage, useIntl, type IntlShape } from "react-intl";

import {
  RepositoryScopeLabel,
  scheduleRepositoryPaths,
} from "../repository-path";
import { formatScheduleTimeZone, schedulePreset } from "../scan-schedule";
import {
  getScheduleState,
  type MonitoringState,
} from "../workflow-monitoring-state";
import {
  ScheduleSyncStatus,
  WorkflowMonitoringStatus,
} from "../workflow-monitoring-status";
import { WorkflowScheduleError } from "../workflow-schedule-list";
import type { WorkflowSchedule } from "../workflow-schedules";
import { WorkbenchButton } from "./controls";
import { WorkbenchStatusBadge } from "./layout";

type PlannedScanActions = {
  toggleLabel: ReactNode;
  onToggle?: () => void;
  onEdit: () => void;
  editDisabled?: boolean;
  readOnly?: boolean;
  onDelete?: () => void;
};

function PlannedScanMenuItems({
  toggleLabel,
  onToggle,
  onEdit,
  editDisabled,
  readOnly,
  onDelete,
}: PlannedScanActions) {
  return (
    <>
      <Menu.Item disabled={!onToggle} onSelect={() => onToggle?.()}>
        {toggleLabel}
      </Menu.Item>
      <Menu.Item disabled={editDisabled} onSelect={onEdit}>
        {readOnly ? (
          <FormattedMessage
            id="codexSecurity.plannedScans.viewConfiguration"
            defaultMessage="View configuration…"
            description="Opens the selected scan configuration in read-only mode."
          />
        ) : (
          <FormattedMessage
            id="codexSecurity.plannedScans.editConfiguration"
            defaultMessage="Edit configuration"
            description="Opens the configuration for the selected scheduled or continuous scan."
          />
        )}
      </Menu.Item>
      <Menu.Item disabled={!onDelete} onSelect={() => onDelete?.()}>
        <FormattedMessage
          id="codexSecurity.plannedScans.deleteConfiguration"
          defaultMessage="Delete configuration"
          description="Opens a confirmation dialog for deleting this scan configuration."
        />
      </Menu.Item>
    </>
  );
}

export function PlannedScanRow({
  title,
  detail,
  state,
  actions,
  busy,
  syncing,
  children,
}: {
  title: string;
  detail: ReactNode;
  state: MonitoringState | undefined;
  actions?: PlannedScanActions;
  busy?: boolean;
  syncing?: boolean;
  children?: ReactNode;
}) {
  const intl = useIntl();
  const menuButton = useRef<HTMLButtonElement>(null);
  const [pendingDelete, setPendingDelete] = useState<(() => void) | null>(null);
  const onDelete = actions?.onDelete;
  const confirmOpen = Boolean(pendingDelete && onDelete);
  return (
    <li className="df-planned-scan-row">
      <div className="flex min-h-[71px] items-center gap-2.5 px-4 py-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-token-text-primary text-[14px] leading-5 tracking-[-0.15px]">
            {title}
          </span>
          <span className="text-token-text-secondary text-[12px] leading-4 wrap-anywhere">
            {detail}
          </span>
        </div>
        {state === "active" ? (
          <WorkbenchStatusBadge variant="success">
            <FormattedMessage
              id="codexSecurity.plannedScans.active"
              defaultMessage="Active"
              description="Badge for an active recurring or continuous scan configuration."
            />
          </WorkbenchStatusBadge>
        ) : state ? (
          <WorkflowMonitoringStatus state={state} />
        ) : null}
        {syncing && <ScheduleSyncStatus />}
        {actions && (
          <Menu>
            <Menu.Trigger>
              <WorkbenchButton
                ref={menuButton}
                className="df-planned-scan-menu"
                type="button"
                color="outlineSurface"
                size="compact"
                radius="full"
                uniform
                loading={busy}
                aria-busy={busy || syncing || undefined}
                aria-label={intl.formatMessage(
                  {
                    id: "codexSecurity.plannedScans.actions",
                    defaultMessage: "More actions for {name}",
                    description:
                      "Opens the actions for this scan configuration on the repository overview.",
                  },
                  { name: title },
                )}
              >
                {syncing ? (
                  <LoadingIndicator size={16} aria-hidden />
                ) : (
                  <DotsHorizontal aria-hidden className="size-4" />
                )}
              </WorkbenchButton>
            </Menu.Trigger>
            <Menu.Content
              className="df-planned-scan-actions"
              align="end"
              width={220}
              onCloseAutoFocus={(event) => {
                if (confirmOpen) event.preventDefault();
              }}
            >
              <PlannedScanMenuItems
                {...actions}
                onDelete={onDelete && (() => setPendingDelete(() => onDelete))}
              />
            </Menu.Content>
          </Menu>
        )}
      </div>
      {confirmOpen && (
        <Modal open onOpenChange={(open) => !open && setPendingDelete(null)}>
          <Modal.Content
            maxWidth={440}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              menuButton.current?.focus();
            }}
          >
            <Modal.Body>
              <Modal.Title>
                <FormattedMessage
                  id="codexSecurity.plannedScans.confirmDeleteTitle"
                  defaultMessage="Delete configuration for {name}?"
                  description="Confirm deleting the named recurring scan or continuous monitoring configuration."
                  values={{ name: title }}
                />
              </Modal.Title>
              <Modal.Description>
                <FormattedMessage
                  id="codexSecurity.plannedScans.confirmDeleteDescription"
                  defaultMessage="This stops future scans from this configuration. Scans already started will continue."
                  description="Explain what happens when a scan configuration is deleted."
                />
              </Modal.Description>
            </Modal.Body>
            <Modal.Footer>
              <WorkbenchButton
                type="button"
                color="outlineSurface"
                autoFocus
                onClick={() => setPendingDelete(null)}
              >
                <FormattedMessage
                  id="defenseFactory.plugin.cancel"
                  defaultMessage="Cancel"
                  description="Cancel the current action"
                />
              </WorkbenchButton>
              <WorkbenchButton
                type="button"
                color="dangerSolid"
                disabled={busy}
                onClick={() => {
                  setPendingDelete(null);
                  pendingDelete?.();
                }}
              >
                <FormattedMessage
                  id="codexSecurity.plannedScans.confirmDelete"
                  defaultMessage="Delete"
                  description="Confirm deleting this scan configuration."
                />
              </WorkbenchButton>
            </Modal.Footer>
          </Modal.Content>
        </Modal>
      )}
      {children}
    </li>
  );
}

function describeCadence(
  intl: IntlShape,
  cadence: WorkflowSchedule["configuration"]["cadence"],
) {
  const { cron_expression, timezone } = cadence;
  const { frequency, time, day } = schedulePreset(cron_expression);
  const zone = formatScheduleTimeZone(timezone, intl.locale);
  const title = intl.formatMessage(
    {
      id: "codexSecurity.plannedScans.scheduleName",
      defaultMessage:
        "{frequency, select, daily {Daily Schedule} custom {Custom Schedule} other {Weekly Schedule}}",
      description:
        "Repository overview row title derived from the saved recurrence of a scan.",
    },
    { frequency },
  );
  if (frequency === "custom")
    return { title, detail: `${cron_expression} ${zone}` };

  // Format the saved wall-clock time without converting it to the viewer's zone.
  const [hour, minute] = time.split(":").map(Number);
  const date = new Date(Date.UTC(2024, 0, 7 + Number(day), hour, minute));
  const detail = intl.formatMessage(
    {
      id: "codexSecurity.plannedScans.cadence",
      defaultMessage:
        "{frequency, select, daily {Daily} weekdays {Weekdays} other {Every {weekday}}} at {time} {zone}",
      description:
        "Recurrence and local time for a repository scan. Zone is the name of its time zone, such as Eastern Time.",
    },
    {
      frequency,
      weekday: intl.formatDate(date, { weekday: "long", timeZone: "UTC" }),
      time: intl.formatTime(date, {
        hour: "numeric",
        minute: "2-digit",
        timeZone: "UTC",
      }),
      zone,
    },
  );
  return { title, detail };
}

export function PlannedWorkflowScanRow({
  schedule,
  actions,
  busy,
}: {
  schedule: WorkflowSchedule;
  actions: PlannedScanActions;
  busy: boolean;
}) {
  const { title, detail } = describeCadence(
    useIntl(),
    schedule.configuration.cadence,
  );
  return (
    <PlannedScanRow
      title={title}
      detail={
        <>
          {detail} ·{" "}
          <RepositoryScopeLabel
            paths={scheduleRepositoryPaths(schedule.configuration)}
            compact
          />
        </>
      }
      state={getScheduleState(schedule)}
      actions={actions}
      busy={busy}
      syncing={schedule.sync_status === "pending" && !schedule.error}
    >
      {schedule.error && (
        <div className="px-4 pb-3">
          <WorkflowScheduleError error={schedule.error} />
        </div>
      )}
    </PlannedScanRow>
  );
}
