import type { components } from "@oai/aardvark-client/components";
import { Pencil } from "@oai/ds/icons/pencil";
import { Plus } from "@oai/ds/icons/plus";
import { Button as ModalButton } from "@oai/ds/ui/button";
import { Modal, useModalController } from "@oai/ds/ui/modal";
import { Select } from "@oai/ds/ui/select";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "./app-context";
import {
  DefenseFactoryRequestError,
  logSecurityEvent,
  openEnvironment,
  securityClient,
} from "./client";
import { CommitScanAgentFields } from "./commit-scan-agent-fields";
import {
  ContinuousScanFields,
  type ContinuousScanDraft,
} from "./continuous-scan-fields";
import type { DefenseFactoryResponse } from "./contract";
import {
  RepositoryReviewField,
  RepositoryReviewSaveError,
  useRepositoryReviewSettings,
} from "./workbench/repository-review-settings";
import { MonitoringEditors } from "./monitoring-editors";
import { isSpendingLimitValid } from "./spending-limit";
import {
  canSaveRepositoryEnvironment,
  getRepositoryConnectionState,
  matchesRepositoryEnvironment,
} from "./repository-connector";
import { invalidateScanLists, scanListQueries } from "./scan-list-queries";
import { RequestState } from "./ui";
import { WorkbenchSkeleton } from "./workbench/layout";
import { WorkbenchButton as Button } from "./workbench/controls";

type SettingsProps = {
  repoId: string;
  configuration?: components["schemas"]["AardvarkScanConfigurationResponse"];
  monitoringUnavailable?: ReactNode;
  repository?: DefenseFactoryResponse<"github_get">;
  onSaved: (
    configuration: components["schemas"]["AardvarkScanConfigurationResponse"],
  ) => Promise<void>;
  onDeleted: () => Promise<void>;
  onCancel: () => void;
  onBusyChange: (busy: boolean) => void;
};

export function MonitoringSettings(props: SettingsProps & { loading?: boolean }) {
  const review = useRepositoryReviewSettings(props.repoId);
  if (props.loading) return (
    <div aria-busy="true" className="space-y-4 p-6">
      <WorkbenchSkeleton className="h-12 w-full" />
      <WorkbenchSkeleton className="h-12 w-full" />
    </div>
  );
  if (!props.configuration && !review.visible) return props.monitoringUnavailable;
  return <MonitoringForm key={props.configuration?.hid} {...props} review={review} />;
}

function MonitoringForm({
  repoId,
  configuration: currentConfiguration,
  monitoringUnavailable,
  repository,
  onSaved,
  onDeleted,
  onCancel,
  onBusyChange,
  review,
}: SettingsProps & { review: ReturnType<typeof useRepositoryReviewSettings> }) {
  const cloud = useCloud();
  const intl = useIntl();
  const cache = useQueryClient();
  // Keep the draft and its optimistic-lock version together until this form closes.
  const [configuration] = useState(currentConfiguration);
  const input: components["schemas"]["ContinuousScanInput"] | undefined =
    configuration?.scan_type === "continuous_scan"
      ? { ...configuration.scan_input, scan_type: "continuous_scan" }
      : undefined;
  const [environmentId, setEnvironmentId] = useState(
    configuration?.scan_input.environment_id ?? "",
  );
  const [enabled, setEnabled] = useState(input?.state ?? "enabled");
  // A saved null cutoff means Earliest; preserve it when editing.
  const initialLookbackDays = input?.lookback_days ?? null;
  type MonitoringDraft = Pick<
    ContinuousScanDraft,
    "lookbackDays" | "notifications" | "spendingLimitUsd"
  >;
  const [savedSpendingLimitUsd, setSavedSpendingLimitUsd] = useState(
    configuration?.spending_limit_usd?.toString() ?? "",
  );
  const [monitoringDraft, setMonitoringDraft] = useState<MonitoringDraft>({
    spendingLimitUsd: savedSpendingLimitUsd,
    lookbackDays: initialLookbackDays,
    notifications: configuration?.notification_rules ?? [],
  });
  const { lookbackDays, notifications } = monitoringDraft;
  const updateMonitoringDraft = (updates: Partial<MonitoringDraft>) =>
    setMonitoringDraft((draft) => ({ ...draft, ...updates }));
  const [editors, setEditors] = useState(
    configuration?.share_targets?.map((target) => target.email) ?? [],
  );
  const [choosingEditors, setChoosingEditors] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const createEnvironmentLabel = intl.formatMessage({
    id: "defenseFactory.plugin.createEnvironment",
    defaultMessage: "Create environment",
    description: "Open the shared Cloud environment creation dialog",
  });
  const editEnvironmentLabel = intl.formatMessage({
    id: "defenseFactory.plugin.editEnvironment",
    defaultMessage: "Edit environment",
    description: "Edit the selected Cloud environment",
  });
  const [saved, setSaved] = useState(false);
  const canWrite =
    !!currentConfiguration && (cloud.identity?.isAdmin ||
    currentConfiguration.owner_id === cloud.identity?.userId ||
    currentConfiguration.permissions?.can_write);
  const configuredConnectorId = configuration?.scan_input.repo_connector_id;
  const { connectorId } = getRepositoryConnectionState(
    cloud,
    repoId,
    configuredConnectorId,
  );
  const monitoringChanged = environmentId !== (configuration?.scan_input.environment_id ?? "") ||
    enabled !== (input?.state ?? "enabled") || lookbackDays !== initialLookbackDays ||
    monitoringDraft.spendingLimitUsd !== savedSpendingLimitUsd ||
    JSON.stringify(notifications) !== JSON.stringify(configuration?.notification_rules ?? []) ||
    JSON.stringify(editors) !== JSON.stringify(configuration?.share_targets?.map(target => target.email) ?? []);
  // Saving PR reviews alone must not patch a scan configuration or require scan edit access.
  const reviewOnly = review.dirty && (!canWrite || !monitoringChanged);
  const canConfigureNotifications = cloud.notifications?.canConfigure === true;
  const invalidNotificationRule = canConfigureNotifications
    ? notifications.find(
        (rule) =>
          rule.name.trim() === "" ||
          rule.destinations.length === 0 ||
          rule.destinations.some(
            (destination) =>
              destination.slack_team_id === "" ||
              destination.channel_id === "" ||
              destination.channel_name === "",
          ),
      )
    : undefined;
  const {
    data: environments,
    error: environmentsError,
    isPending: environmentsPending,
    isFetching: environmentsFetching,
    refetch: refreshEnvironments,
  } = useQuery({
    queryKey: [
      "monitoring-environments",
      cloud.accountId,
      cloud.identity?.workspaceId,
      cloud.identity?.userId,
      repoId,
      connectorId,
    ],
    queryFn: () => securityClient.request({ operation: "environments_list" }),
    enabled: !!configuration,
    staleTime: 60_000,
  });
  const compatible = environments?.filter((env) =>
    matchesRepositoryEnvironment(env, repoId, connectorId),
  );
  const environmentsReady =
    !environmentsPending && !environmentsFetching && !environmentsError;
  const canEditEnvironment =
    environmentsReady &&
    compatible?.find((environment) => environment.id === environmentId)
      ?.permissions?.can_write === true;
  const canSaveEnvironment = canSaveRepositoryEnvironment({
    environments: compatible,
    discoveryReady: environmentsReady,
    selectedId: environmentId,
    configuredId: configuration?.scan_input.environment_id,
    canCreate: false,
  });
  const {
    mutate: editEnvironment,
    error: editorError,
    isPending: editing,
  } = useMutation({
    mutationFn: (id?: string) => {
      if (!environmentsReady)
        throw new Error("Wait for compatible Cloud environments to load");
      return openEnvironment(
        id,
        repository
          ? {
              id: repository.id,
              fullName: repository.repository_full_name,
              githubConnectorId: connectorId,
            }
          : undefined,
      );
    },
    onSuccess: async ({ environmentId: id }) => {
      await Promise.all([
        refreshEnvironments(),
        cache.invalidateQueries({
          queryKey: scanListQueries(securityClient, cloud).environments()
            .queryKey,
        }),
      ]);
      if (id) setEnvironmentId(id);
    },
  });
  const {
    mutate: save,
    error,
    isPending,
  } = useMutation({
    mutationFn: async () => {
      if (review.dirty) {
        await review.save();
        if (reviewOnly) return null;
      }
      if (!configuration || !canWrite) throw new Error("Monitoring is read-only.");
      if (!canSaveEnvironment)
        throw new Error("Choose a compatible Cloud environment");
      if (!isSpendingLimitValid(monitoringDraft.spendingLimitUsd))
        throw new Error("Enter a valid spending limit");
      const shareTargets = editors.map((email) => ({
        type: "user" as const,
        email,
        permission: "editor" as const,
      }));
      const notificationRules = canConfigureNotifications
        ? notifications.map((rule) => ({
            ...rule,
            destinations: rule.destinations.map(
              ({ slack_team_id, channel_id }) => ({
                destination_type: "slack_channel" as const,
                slack_team_id,
                channel_id,
              }),
            ),
          }))
        : undefined;
      const request = {
        operation: "monitoring_update" as const,
        parameters: { path: { id: configuration.hid || configuration.id } },
        requestBody: {
          version: configuration.version,
          spending_limit_usd:
            monitoringDraft.spendingLimitUsd === savedSpendingLimitUsd
              ? undefined
              : monitoringDraft.spendingLimitUsd || null,
          environment_id: environmentId,
          state: enabled,
          lookback_days:
            lookbackDays === (input?.lookback_days ?? null)
              ? undefined
              : lookbackDays,
          share_targets: shareTargets,
          notification_rules: notificationRules,
        },
      };
      return securityClient.request(request);
    },
    onSuccess: async (savedConfiguration) => {
      if (!savedConfiguration) {
        onCancel();
        return;
      }
      const savedLimit =
        savedConfiguration.spending_limit_usd?.toString() ?? "";
      setSavedSpendingLimitUsd(savedLimit);
      updateMonitoringDraft({ spendingLimitUsd: savedLimit });
      logSecurityEvent({
        name: "CodexSecurityMonitoringSettingsSaved",
        data: {
          repoId,
          scanEnabled:
            "state" in savedConfiguration.scan_input
              ? savedConfiguration.scan_input.state === "enabled"
              : undefined,
          isNewConfig: false,
          lookbackDays:
            "lookback_days" in savedConfiguration.scan_input
              ? savedConfiguration.scan_input.lookback_days ?? undefined
              : undefined,
          scanConfigurationId: savedConfiguration.id,
          editorCount: savedConfiguration.share_targets?.length ?? 0,
          editorsAddedCount: (savedConfiguration.share_targets ?? []).filter(
            (target) =>
              !(configuration?.share_targets ?? []).some(
                (previous) =>
                  previous.email.toLowerCase() === target.email.toLowerCase(),
              ),
          ).length,
          editorsRemovedCount: (configuration?.share_targets ?? []).filter(
            (previous) =>
              !(savedConfiguration.share_targets ?? []).some(
                (target) =>
                  previous.email.toLowerCase() === target.email.toLowerCase(),
              ),
          ).length,
        },
      });
      setSaved(true);
      await Promise.all([
        invalidateScanLists(cache, cloud, true),
        onSaved(savedConfiguration),
        cache.invalidateQueries({ queryKey: ["monitoring-metadata"] }),
      ]);
    },
  });
  const {
    mutate: remove,
    error: deleteError,
    isPending: deleting,
    reset: resetDelete,
  } = useMutation({
    mutationFn: () => {
      if (!configuration || !canWrite) throw new Error("Monitoring is read-only.");
      return securityClient.request({
        operation: "monitoring_delete",
        parameters: {
          path: { id: configuration.hid || configuration.id },
        },
      });
    },
    onSuccess: async () => {
      await Promise.all([
        invalidateScanLists(cache, cloud),
        onDeleted(),
        cache.invalidateQueries({ queryKey: ["monitoring-metadata"] }),
        cache.invalidateQueries({ queryKey: ["deleted-monitoring"] }),
      ]);
    },
  });
  const busy = isPending || deleting || editing || choosingEditors;
  useModalController({
    onRequestClose: () => (busy || confirmDelete ? "deny" : "allow"),
  });
  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);
  const saveLabel = review.visible ? intl.formatMessage({
    id: "security.repository.settings.save",
    defaultMessage: "Save settings",
    description: "Save changes to repository settings.",
  }) : intl.formatMessage({
    id: "defenseFactory.plugin.saveCommitMonitoring",
    defaultMessage: "Save monitoring settings",
    description:
      "Save continuous monitoring settings without changing recurring scan schedules.",
  });
  const saveDisabledReason = (() => {
    if (reviewOnly && !busy && !confirmDelete) return null;
    if (!isSpendingLimitValid(monitoringDraft.spendingLimitUsd))
      return intl.formatMessage({
        id: "defenseFactory.monitoring.spendingLimit.saveInvalid",
        defaultMessage: "Enter a valid spending limit before saving.",
        description:
          "Explains why saving an invalid spending limit is unavailable.",
      });
    if (isPending)
      return intl.formatMessage({
        id: "defenseFactory.monitoring.save.disabled.saving",
        defaultMessage: "Your changes are being saved.",
        description:
          "Tooltip on the unavailable Save button in monitoring settings while a save is in progress.",
      });
    if (deleting || confirmDelete)
      return intl.formatMessage({
        id: "defenseFactory.monitoring.save.disabled.deleting",
        defaultMessage:
          "Finish or cancel deleting the configuration before saving.",
        description:
          "Tooltip explaining that Save in monitoring settings is unavailable while its delete confirmation is open or deletion is in progress.",
      });
    if (editing)
      return intl.formatMessage({
        id: "defenseFactory.monitoring.save.disabled.editingEnvironment",
        defaultMessage: "Finish editing the environment before saving.",
        description:
          "Tooltip on the unavailable Save button in monitoring settings while the Cloud environment editor is open.",
      });
    if (choosingEditors)
      return intl.formatMessage({
        id: "defenseFactory.monitoring.save.disabled.editors",
        defaultMessage: "Finish choosing editors before saving.",
        description:
          "Tooltip on the unavailable Save button in monitoring settings while the host's editor picker is open.",
      });
    if (invalidNotificationRule) {
      if (!invalidNotificationRule.name.trim())
        return intl.formatMessage({
          id: "defenseFactory.monitoring.save.disabled.ruleName",
          defaultMessage: "Give each notification rule a name before saving.",
          description:
            "Tooltip on the unavailable Save button in monitoring settings when a Slack notification rule has no name.",
        });
      if (!invalidNotificationRule.destinations.length)
        return intl.formatMessage({
          id: "defenseFactory.monitoring.save.disabled.ruleDestination",
          defaultMessage:
            "Add a Slack channel to each notification rule before saving.",
          description:
            "Tooltip on the unavailable Save button in monitoring settings when a notification rule has no destination channel.",
        });
      return intl.formatMessage({
        id: "defenseFactory.monitoring.save.disabled.validateChannels",
        defaultMessage:
          "Select a workspace and validate every notification channel before saving.",
        description:
          "Tooltip on the unavailable Save button in monitoring settings when any Slack destination is missing a workspace, channel ID, or successful channel validation.",
      });
    }
    if (!canSaveEnvironment) {
      if (environmentsPending || environmentsFetching)
        return intl.formatMessage({
          id: "defenseFactory.monitoring.save.disabled.loadingEnvironments",
          defaultMessage:
            "Wait for environments to finish loading before saving.",
          description:
            "Tooltip on the unavailable Save button in monitoring settings while compatible Cloud environments are loading.",
        });
      if (environmentsError)
        return intl.formatMessage({
          id: "defenseFactory.monitoring.save.disabled.environmentsError",
          defaultMessage: "Reload environments before saving.",
          description:
            "Tooltip on the unavailable Save button after Cloud environment discovery fails. The environment field has a retry action.",
        });
      return intl.formatMessage({
        id: "defenseFactory.monitoring.save.disabled.environment",
        defaultMessage: "Choose an available environment before saving.",
        description:
          "Tooltip on the unavailable Save button in monitoring settings when the selected Cloud environment is missing or incompatible with the repository.",
      });
    }
    return null;
  })();
  return (
    <Modal.Form
      className="df-monitoring-form"
      onSubmit={(e) => {
        e.preventDefault();
        if ((canWrite || review.dirty) && !busy && !saveDisabledReason) save();
      }}
    >
      <Modal.Body className="df-monitoring-body" style={{ gap: 0 }}>
        <RepositoryReviewField review={review} busy={busy || confirmDelete} saveFailed={error instanceof RepositoryReviewSaveError} />
        {configuration ? <fieldset
          disabled={!canWrite || isPending || deleting}
          className="df-monitoring-fields"
        >
          <label className="df-monitoring-field df-monitoring-switch-row">
            <FormattedMessage
              id="defenseFactory.plugin.continuousScanning"
              defaultMessage="Continuous monitoring"
              description="Configure automatic scans of new repository commits"
            />
            <span className="df-monitoring-toggle">
              <input
                type="checkbox"
                role="switch"
                checked={enabled === "enabled"}
                onChange={(event) =>
                  setEnabled(event.target.checked ? "enabled" : "disabled")
                }
              />
            </span>
          </label>
          <div className="df-monitoring-field">
            <label
              id="monitoring-environment-label"
              htmlFor="monitoring-environment"
            >
              <FormattedMessage
                id="defenseFactory.plugin.cloudEnvironment"
                defaultMessage="Environment"
                description="Cloud runtime environment for a scan"
              />
            </label>
            <div className="df-monitoring-field-label">
              <div className="df-monitoring-environment-control">
                <Select
                  id="monitoring-environment"
                  aria-labelledby="monitoring-environment-label"
                  triggerClassName="df-control"
                  value={environmentId ?? ""}
                  disabled={
                    !environmentsReady ||
                    editing ||
                    !canWrite ||
                    isPending ||
                    deleting
                  }
                  loading={environmentsPending || environmentsFetching}
                  options={
                    compatible?.map((env) => ({
                      value: env.id,
                      label: env.label,
                    })) ?? []
                  }
                  onChange={(option) => setEnvironmentId(option.value)}
                  placeholder={intl.formatMessage({
                    id: "defenseFactory.plugin.chooseEnvironment",
                    defaultMessage: "Choose an environment",
                    description: "Choose a compatible Cloud environment",
                  })}
                />
                {canEditEnvironment && (
                  <Tooltip content={editEnvironmentLabel}>
                    <Button
                      color="ghostSecondary"
                      size="iconCircle"
                      onClick={() => editEnvironment(environmentId)}
                      disabled={editing}
                      aria-label={editEnvironmentLabel}
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </Button>
                  </Tooltip>
                )}
                <Tooltip content={createEnvironmentLabel}>
                  <Button
                    color="ghostSecondary"
                    size="iconCircle"
                    onClick={() => editEnvironment(undefined)}
                    disabled={!environmentsReady}
                    loading={editing}
                    aria-label={createEnvironmentLabel}
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                  </Button>
                </Tooltip>
              </div>
              {environmentsError && (
                <RequestState
                  error={environmentsError}
                  retry={() => refreshEnvironments()}
                >
                  <FormattedMessage
                    id="defenseFactory.request.error.environments"
                    defaultMessage="Environments couldn’t be loaded."
                    description="Inline error beside monitoring environment settings, with an action to reload the available environments."
                  />
                </RequestState>
              )}
              {editorError && (
                <RequestState error={editorError}>
                  <FormattedMessage
                    id="defenseFactory.request.error.environmentEditor"
                    defaultMessage="The environment couldn’t be opened. Please try again."
                    description="Inline failure after opening the Cloud environment editor. The environment action can be retried."
                  />
                </RequestState>
              )}
            </div>
          </div>
          <ContinuousScanFields
            value={monitoringDraft}
            initialLookbackDays={initialLookbackDays}
            onChange={updateMonitoringDraft}
            disabled={!canWrite || isPending || deleting}
            allowEarliest
          >
            {input && (
              <CommitScanAgentFields
                key={configuration.id}
                disabled={!canWrite || isPending || deleting}
              />
            )}
            <MonitoringEditors
              value={editors}
              onChange={setEditors}
              onBusyChange={setChoosingEditors}
              disabled={!canWrite || isPending || deleting}
            />
          </ContinuousScanFields>
        </fieldset> : monitoringUnavailable}
      </Modal.Body>
      <Modal.Footer className="df-monitoring-footer">
        {error && !(error instanceof RepositoryReviewSaveError) && (
          <div className="df-monitoring-save-error">
            <RequestState error={error}>
              {error instanceof DefenseFactoryRequestError &&
              (error.status === 409 || error.status === 412) ? (
                <FormattedMessage
                  id="defenseFactory.request.error.monitoringConflict"
                  defaultMessage="These settings changed in another session. Close and reopen settings to load the latest version."
                  description="Monitoring version conflict; existing edits are preserved until the user closes the form."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.request.error.monitoring"
                  defaultMessage="Continuous monitoring settings couldn’t be updated. Please try again."
                  description="Inline notice when saving monitoring settings fails. Form values remain available for retry."
                />
              )}
            </RequestState>
          </div>
        )}
        <div>
          {canWrite && (
            <Modal
              open={confirmDelete}
              onOpenChange={(open) => {
                if (!deleting) {
                  if (open) resetDelete();
                  setConfirmDelete(open);
                }
              }}
            >
              <Modal.Trigger>
                <ModalButton
                  color="danger"
                  variant="ghost"
                  size="xl"
                  opticallyAlign="start"
                  disabled={isPending || deleting || editing || confirmDelete}
                >
                  <FormattedMessage
                    id="defenseFactory.plugin.deleteCommitMonitoring"
                    defaultMessage="Delete continuous monitoring"
                    description="Delete only commit-triggered monitoring; recurring scan schedules are unaffected."
                  />
                </ModalButton>
              </Modal.Trigger>
              <Modal.Content
                portalClassName="df-modal-portal"
                maxWidth={440}
                backdrop="fade"
              >
                <Modal.Body>
                  <Modal.Title>
                    {cloud.workflowSchedulingEnabled === true ? (
                      <FormattedMessage
                        id="defenseFactory.plugin.deleteCommitMonitoringConfirm"
                        defaultMessage="Delete continuous monitoring? Your scheduled scans will not change."
                        description="Confirm deleting repository monitoring"
                      />
                    ) : (
                      <FormattedMessage
                        id="defenseFactory.plugin.deleteConfirm"
                        defaultMessage="Delete this monitoring configuration?"
                        description="Confirm deleting repository monitoring"
                      />
                    )}
                  </Modal.Title>
                  <Modal.Description>
                    <FormattedMessage
                      id="defenseFactory.plugin.recoveryWindow.repositoriesMenu"
                      defaultMessage="You can restore it for 30 days from the Repositories menu under Restore deleted configurations."
                      description="Monitoring recovery period and location of the restore action in the repository overflow menu."
                    />
                  </Modal.Description>
                  {deleteError && (
                    <RequestState error={deleteError}>
                      <FormattedMessage
                        id="defenseFactory.monitoring.delete.error"
                        defaultMessage="The configuration couldn’t be deleted. Please try again."
                        description="Inline failure after confirming deletion of a repository's monitoring configuration. The Delete configuration action can be retried."
                      />
                    </RequestState>
                  )}
                </Modal.Body>
                <Modal.Footer className="df-monitoring-delete-footer">
                  <Modal.Close>
                    <ModalButton
                      color="primary"
                      variant="outline"
                      size="xl"
                      disabled={deleting}
                      autoFocus
                    >
                      <FormattedMessage
                        id="defenseFactory.plugin.cancel"
                        defaultMessage="Cancel"
                        description="Cancel the current action"
                      />
                    </ModalButton>
                  </Modal.Close>
                  <ModalButton
                    color="danger"
                    size="xl"
                    onClick={() => remove()}
                    loading={deleting}
                  >
                    <FormattedMessage
                      id="defenseFactory.plugin.deleteCommitMonitoring"
                      defaultMessage="Delete continuous monitoring"
                      description="Delete only commit-triggered monitoring; recurring scan schedules are unaffected."
                    />
                  </ModalButton>
                </Modal.Footer>
              </Modal.Content>
            </Modal>
          )}
        </div>
        <div className="df-monitoring-footer-actions">
          {saved && (
            <span role="status">
              <FormattedMessage
                id="defenseFactory.plugin.saved"
                defaultMessage="Saved"
                description="Changes were saved"
              />
            </span>
          )}
          <ModalButton
            color="primary"
            variant="outline"
            size="xl"
            onClick={onCancel}
            disabled={isPending || deleting || editing}
          >
            {canWrite || review.canEdit ? (
              <FormattedMessage
                id="defenseFactory.plugin.cancel"
                defaultMessage="Cancel"
                description="Cancel the current action"
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.monitoring.done.button.label"
                defaultMessage="Done"
                description="Close read-only monitoring settings."
              />
            )}
          </ModalButton>
          {(canWrite || review.canEdit) && (
            <Tooltip content={saveDisabledReason}>
              <span
                className="df-monitoring-save"
                tabIndex={saveDisabledReason ? 0 : undefined}
                role={saveDisabledReason ? "group" : undefined}
                aria-label={saveDisabledReason ? saveLabel : undefined}
                aria-disabled={saveDisabledReason ? true : undefined}
              >
                <ModalButton
                  color="primary"
                  size="xl"
                  type="submit"
                  loading={isPending}
                  disabled={!!saveDisabledReason || (!canWrite && !review.dirty)}
                >
                  {saveLabel}
                </ModalButton>
              </span>
            </Tooltip>
          )}
        </div>
      </Modal.Footer>
    </Modal.Form>
  );
}

function Section({
  title,
  children,
  actions,
}: {
  title: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="df-monitoring-section">
      <div className="df-monitoring-section-header">
        <h3 className="df-monitoring-section-title">{title}</h3>
        {actions}
      </div>
      <div className="df-monitoring-section-content">{children}</div>
    </section>
  );
}
