import { DetailBreadcrumbs } from "./breadcrumbs";
import { useProposedUI } from "../validation-preview/preview-context";
import { RepositoryThreatModelsPanel } from "./repository-threat-models";
import { generatedThreatModel } from "./generated-threat-model";
import { RepositorySecurityContext } from "./repository-security-context";
import type { components } from "@oai/aardvark-client/components";
import { Modal } from "@oai/ds/ui/modal";
import { useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation } from "react-router";

import { usePageView } from "../use-page-view";
import { useCloud } from "../app-context";
import {
  NewScanLink,
  useNativeSidebarNewScanAvailable,
} from "../billing-plan-access";
import { logSecurityEvent } from "../client";
import { AppLink } from "../link";
import { MonitoringStatus } from "../monitoring-status";
import { monitoringStatus } from "../monitoring-status-model";
import { DateTime } from "../ui";
import { ActivePlannedScans } from "./active-planned-scans";
import { WorkbenchButton as Button, WorkbenchLink } from "./controls";
import { WorkbenchIcon } from "./icons";
import { WorkbenchSkeleton, WorkbenchState } from "./layout";
import { RepositoryScanActivity } from "./repository-scan-activity";
import { RepositoryCost } from "./repository-cost";
import { RepositoryMetadataRow } from "./repository-metadata-row";
import { workbenchStyles } from "./styles";
import { clearPagination } from "./table-pagination";

type Configuration = components["schemas"]["AardvarkScanConfigurationResponse"];
type ConfigurationSummary =
  components["schemas"]["AardvarkScanConfigurationListItem"];
type MonitoringMetadata =
  components["schemas"]["ScanConfigurationMetadataItem"];
type RepositorySection =
  | "overview"
  | "findings"
  | "scans"
  | "threat-models"
  | "security-reviews"
  | "context";

function currentStepLabel(
  step: ConfigurationSummary["current_step"],
): ReactNode {
  switch (step) {
    case "initialized":
      return "Initialized";
    case "waiting_for_new_commits":
      return "Waiting for new commits";
    case "generating_threat_model":
      return "Generating threat model";
    case "threat_model_generated":
      return "Threat model ready";
    case "scanning_commit":
      return "Scanning a commit";
    default:
      return "—";
  }
}

export function WorkbenchRepositoryDetail({
  canEditMonitoring,
  children,
  configuration,
  configurationSummary,
  defaultBranch,
  scopeLoading = false,
  monitoringLoading = false,
  configurationLoading = false,
  configurationError,
  repositoryLoading = false,
  monitoringMetadata,
  fullName,
  repoId,
  repoUrl,
  repoConnectorId,
  section,
  settings,
  monitoringError,
}: {
  canEditMonitoring: boolean;
  monitoringError?: ReactNode;
  children?: ReactNode;
  configuration?: Configuration;
  configurationSummary?: ConfigurationSummary;
  defaultBranch?: string | null;
  scopeLoading?: boolean;
  monitoringLoading?: boolean;
  configurationLoading?: boolean;
  configurationError?: ReactNode;
  repositoryLoading?: boolean;
  // null means the loaded repository list confirmed no continuous monitoring.
  monitoringMetadata?: MonitoringMetadata | null;
  fullName?: string;
  repoId: string;
  repoUrl?: string;
  repoConnectorId?: string;
  section: RepositorySection;
  settings: (
    onClose: () => void,
    onBusyChange: (busy: boolean) => void,
  ) => ReactNode;
}) {
  const proposed = useProposedUI();
  const intl = useIntl();
  const cloud = useCloud();
  const location = useLocation();
  const sidebarNewScanAvailable = useNativeSidebarNewScanAvailable();
  const [showSettings, setShowSettings] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const isScanDetail = /^\/repositories\/[^/]+\/scans\/[^/]+$/.test(
    location.pathname,
  );
  const monitoring = configuration ?? configurationSummary;
  const displayMonitoring = monitoring ?? monitoringMetadata ?? undefined;
  const monitoringUnknown =
    monitoringLoading && !monitoring && monitoringMetadata === undefined;
  const state = monitoringStatus(displayMonitoring)?.state;
  const updatedAt =
    configuration?.updated_at ?? configurationSummary?.updated_at;
  const loading =
    scopeLoading ||
    monitoringLoading ||
    configurationLoading ||
    repositoryLoading;
  const scanLabel = (
    <FormattedMessage
      id="codexSecurity.workbench.repositories.scan.button.label"
      defaultMessage="Scan"
      description="Short action in the repository header that opens the new scan form for this repository."
    />
  );
  const hasReviewSettings = cloud.securityReviewRolloutEnabled === true;
  const settingsLabel = proposed || hasReviewSettings
    ? intl.formatMessage({
        id: "codexSecurity.workbench.repositories.settings.button.label",
        defaultMessage: "Repository settings",
        description: "Button and dialog title for this repository's settings.",
      })
    : intl.formatMessage({
        id: "codexSecurity.workbench.repositories.continuousScanning.settings.label",
        defaultMessage: "Continuous scanning settings",
        description:
          "Button and dialog title for configuring automatic scans of new commits in this repository.",
      });
  const continuousInput =
    configuration && "lookback_days" in configuration.scan_input
      ? configuration.scan_input
      : configurationSummary &&
          "lookback_days" in configurationSummary.scan_input
        ? configurationSummary.scan_input
        : undefined;
  usePageView(
    section === "overview" && !loading && !monitoringError
      ? {
          page: "repository",
          repoId,
          repoConnectorId:
            monitoring?.scan_input.repo_connector_id ?? repoConnectorId,
          scanConfigurationId: monitoring?.id,
          environmentId: monitoring?.scan_input.environment_id ?? undefined,
          ownerId: monitoring?.owner_id ?? undefined,
          monitoringState: state ?? "unmonitored",
          scanStatusState: monitoring?.status?.state,
        }
      : null,
    `${repoId}:${section}`,
  );
  const threatModel = generatedThreatModel(configuration);
  function onSettingsOpenChange(open: boolean) {
    if (settingsBusy) return;
    if (open && !showSettings)
      logSecurityEvent({
        name: "CodexSecurityRepositoryAction",
        data: {
          repoId,
          scanConfigurationId: monitoring?.id,
          action: "monitoring_settings",
        },
      });
    setShowSettings(open);
  }
  const repositoryPath = `/repositories/${encodeURIComponent(repoId)}`;
  const repositorySearch = new URLSearchParams(location.search);
  repositorySearch.delete("scope");
  if (repoUrl) repositorySearch.set("repo", repoUrl);
  else repositorySearch.delete("repo");
  repositorySearch.set("repo_id", repoId);
  const configurationId =
    configuration?.hid ||
    configuration?.id ||
    configurationSummary?.hid ||
    configurationSummary?.id;
  if (configurationId) {
    repositorySearch.set("scan_configuration_id", configurationId);
  }
  const continuousScanSearch = new URLSearchParams({
    ...(repoUrl ? { repo: repoUrl } : {}),
    repo_id: repoId,
    scope: "diff",
  });
  const continuousScanPath = `/scans/new?${continuousScanSearch}`;
  function sectionHref(nextSection: RepositorySection) {
    const parameters = new URLSearchParams(repositorySearch);
    if (nextSection !== section) {
      // Each history tab uses its own cursor format and pagination state.
      clearPagination(parameters);
      if (proposed) {
        for (const key of [
          "document",
          "policy",
          "policy_view",
          "panel",
          "scan_id",
          "status",
          "q",
        ])
          parameters.delete(key);
      }
    }
    const path = nextSection === "overview" ? "" : `/${nextSection}`;
    return `${repositoryPath}${path}?${parameters}`;
  }

  if (isScanDetail) {
    return children;
  }

  const threatModelSection = (
    <RepositoryThreatModelsPanel
      repoId={repoId}
      legacyModel={threatModel?.content}
    />
  );
  const securityContext = (
    <RepositorySecurityContext
      key={repoId}
      repoId={repoId}
      connectorId={repoConnectorId}
      repoUrl={repoUrl}
      fullName={fullName}
      configuration={configuration}
      model={threatModel}
      configurationError={configurationError}
      configurationLoading={configurationLoading}
      expanded={section === "context"}
    />
  );
  if (proposed && section === "context") {
    return (
      <section className="df-repository-detail repository-context-page">
        <h1 className="sr-only">Security context</h1>
        <DetailBreadcrumbs
          collection="repositories"
          parent={{
            label: fullName ?? repoId,
            to: sectionHref("overview"),
            state: location.state,
          }}
          label="Security context"
        />
        {securityContext}
      </section>
    );
  }
  return (
    <section className="df-repository-detail flex w-full min-w-0 flex-col gap-6">
      {loading && (
        <span role="status" className="sr-only">
          <FormattedMessage
            id="codexSecurity.workbench.repositories.loading"
            defaultMessage="Loading repository details…"
            description="Announced while repository details are loading in place."
          />
        </span>
      )}
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="sr-only">{fullName ?? repoId}</h1>
        <DetailBreadcrumbs
          collection="repositories"
          label={fullName ?? repoId}
        />
        <div className="df-repository-header-actions flex flex-wrap items-center gap-2">
          {monitoring || monitoringLoading || scopeLoading || hasReviewSettings ? (
            <Modal open={showSettings} onOpenChange={onSettingsOpenChange}>
              <Modal.Trigger>
                <Button
                  color="outlineSurface"
                  disabled={monitoringLoading || scopeLoading}
                >
                  {settingsLabel}
                </Button>
              </Modal.Trigger>
              <Modal.Content
                portalClassName="df-modal-portal"
                maxWidth={760}
                className="df-repository-modal"
                backdrop="fade"
                {...(proposed || hasReviewSettings ? { "aria-describedby": undefined } : {})}
              >
                <div className="df-repository-modal-header">
                  <Modal.Title>{settingsLabel}</Modal.Title>
                  {!proposed && !hasReviewSettings && (
                    <Modal.Description>
                      <FormattedMessage
                        id="defenseFactory.plugin.monitoringDescription"
                        defaultMessage="Automatically scan new commits using the selected Cloud environment"
                        description="Continuous monitoring runs on the server"
                      />
                    </Modal.Description>
                  )}
                  <Modal.Close>
                    <Button
                      color="ghostSecondary"
                      uniform
                      disabled={settingsBusy}
                      className="df-repository-modal-close"
                      aria-label={intl.formatMessage({
                        id: "codexSecurity.workbench.repositories.monitoringSettings.close.label",
                        defaultMessage: proposed || hasReviewSettings
                          ? "Close repository settings"
                          : "Close continuous monitoring settings",
                        description:
                          "Accessible label for the close button in the repository monitoring dialog.",
                      })}
                    >
                      <WorkbenchIcon name="close" />
                    </Button>
                  </Modal.Close>
                  {!canEditMonitoring && configuration ? (
                    <WorkbenchState variant="inline">
                      <FormattedMessage
                        id="codexSecurity.workbench.repositories.monitoringSettings.readOnly"
                        defaultMessage="You can view these continuous monitoring settings, but only the owner or a workspace administrator can change them."
                        description="Read-only notice above repository monitoring settings."
                      />
                    </WorkbenchState>
                  ) : null}
                </div>
                {showSettings
                  ? settings(() => setShowSettings(false), setSettingsBusy)
                  : null}
              </Modal.Content>
            </Modal>
          ) : null}
          {!monitoring && !monitoringLoading && !scopeLoading ? (
            <NewScanLink
              to={continuousScanPath}
              state={{ backgroundLocation: location }}
              color="outlineSurface"
            >
              <FormattedMessage
                id="codexSecurity.workbench.repositories.setupHeading"
                defaultMessage="Set up continuous monitoring"
                description="Heading for an unmonitored repository."
              />
            </NewScanLink>
          ) : null}
          {sidebarNewScanAvailable ? null : repoUrl && !scopeLoading ? (
            <NewScanLink
              to={`/scans/new?${repositorySearch}`}
              state={{ backgroundLocation: location }}
            >
              {scanLabel}
            </NewScanLink>
          ) : (
            <Button disabled>{scanLabel}</Button>
          )}
        </div>
      </header>

      <nav
        aria-label={intl.formatMessage({
          id: "codexSecurity.workbench.repositories.sectionsAriaLabel",
          defaultMessage: "Repository sections",
          description:
            "Navigation for the overview, findings, scans, and security reviews of one repository.",
        })}
        className={workbenchStyles.tabList}
      >
        <RepositoryNavigationLink
          active={section === "overview"}
          to={sectionHref("overview")}
        >
          <FormattedMessage
            id="codexSecurity.workbench.repositories.sectionOverview"
            defaultMessage="Overview"
            description="Repository overview tab."
          />
        </RepositoryNavigationLink>
        <RepositoryNavigationLink
          active={section === "findings"}
          to={sectionHref("findings")}
        >
          <FormattedMessage
            id="codexSecurity.workbench.repositories.sectionFindings"
            defaultMessage="Findings"
            description="Repository findings tab."
          />
        </RepositoryNavigationLink>
        <RepositoryNavigationLink
          active={section === "scans"}
          to={sectionHref("scans")}
          onClick={() =>
            logSecurityEvent({
              name: "CodexSecurityRepositoryAction",
              data: {
                repoId,
                scanConfigurationId: monitoring?.id,
                action: "view_scan_history",
              },
            })
          }
        >
          <FormattedMessage
            id="codexSecurity.workbench.repositories.sectionScans"
            defaultMessage="Scans"
            description="Repository scans tab."
          />
        </RepositoryNavigationLink>
        {cloud.securityReviewRolloutEnabled === true ? (
          <RepositoryNavigationLink
            active={section === "security-reviews"}
            to={sectionHref("security-reviews")}
          >
            <FormattedMessage
              id="codexSecurity.workbench.repositories.sectionSecurityReviews"
              defaultMessage="Security reviews"
              description="Repository Security Review history tab."
            />
          </RepositoryNavigationLink>
        ) : null}
      </nav>
      {children ??
        (section === "threat-models" ? (
          threatModelSection
        ) : (
          <div className="df-repository-overview grid items-start gap-x-10 gap-y-6">
            <aside className="df-repository-metadata min-w-0">
              <dl className="flex flex-col gap-4">
                <RepositoryMetadataRow
                  label={intl.formatMessage({
                    id: "defenseFactory.plugin.commitMonitoringStatus",
                    defaultMessage: "Continuous monitoring",
                    description: "Repository monitoring status label.",
                  })}
                  value={
                    monitoringError ??
                    (monitoringUnknown ? (
                      <WorkbenchSkeleton className="h-5 w-24" />
                    ) : (
                      <MonitoringStatus configuration={displayMonitoring} />
                    ))
                  }
                />
                <RepositoryMetadataRow
                  label={intl.formatMessage({
                    id: "codexSecurity.workbench.repositories.metadataBranch",
                    defaultMessage: "Default branch",
                    description: "Repository default branch label.",
                  })}
                  value={
                    defaultBranch ??
                    (repositoryLoading ? (
                      <WorkbenchSkeleton className="h-5 w-24" />
                    ) : (
                      "—"
                    ))
                  }
                />
                <RepositoryMetadataRow
                  label={intl.formatMessage({
                    id: "codexSecurity.workbench.repositories.metadataOwner",
                    defaultMessage: "Continuous monitoring owner",
                    description: "Repository monitoring owner label.",
                  })}
                  value={
                    configuration?.owner?.email ??
                    configurationSummary?.owner?.email ??
                    monitoringMetadata?.owner_email ??
                    (monitoringUnknown ? (
                      <WorkbenchSkeleton className="h-5 w-40" />
                    ) : (
                      "—"
                    ))
                  }
                />
                {updatedAt ? (
                  <RepositoryMetadataRow
                    label={intl.formatMessage({
                      id: "codexSecurity.workbench.repositories.metadataMonitoringUpdated",
                      defaultMessage: "Continuous monitoring updated",
                      description:
                        "Timestamp of the last monitoring-settings update.",
                    })}
                    value={<DateTime value={updatedAt} />}
                  />
                ) : null}
                {!monitoringError &&
                monitoring?.scan_type === "continuous_scan" &&
                configurationId ? (
                  <RepositoryCost configurationId={configurationId} />
                ) : null}
                {continuousInput?.lookback_days != null ? (
                  <RepositoryMetadataRow
                    label={intl.formatMessage({
                      id: "codexSecurity.workbench.repositories.metadataHistory",
                      defaultMessage: "Commit history",
                      description:
                        "Configured continuous-monitoring lookback period.",
                    })}
                    value={intl.formatMessage(
                      {
                        id: "codexSecurity.workbench.repositories.metadataHistoryValue",
                        defaultMessage:
                          "{days, plural, one {# day} other {# days}}",
                        description:
                          "Number of days of commit history monitored.",
                      },
                      { days: continuousInput.lookback_days },
                    )}
                  />
                ) : null}
                {state === "active" && configurationSummary?.current_step ? (
                  <RepositoryMetadataRow
                    label={intl.formatMessage({
                      id: "codexSecurity.workbench.repositories.metadataLastReportedActivity",
                      defaultMessage: "Last reported activity",
                      description:
                        "Last activity recorded by continuous monitoring.",
                    })}
                    value={currentStepLabel(configurationSummary.current_step)}
                  />
                ) : null}
              </dl>
            </aside>

            <div className="df-repository-main flex min-w-0 flex-col gap-6">
              <RepositoryScanActivity
                loading={scopeLoading}
                configurationId={configurationId}
                configurationRecordIds={[
                  configuration?.id,
                  configuration?.hid,
                  configurationSummary?.id,
                  configurationSummary?.hid,
                ].filter((value): value is string => Boolean(value))}
                repoConnectorId={
                  configuration?.scan_input.repo_connector_id ??
                  configurationSummary?.scan_input.repo_connector_id ??
                  null
                }
                repoId={repoId}
                repoUrl={repoUrl}
              />

              <ActivePlannedScans
                key={repoId}
                repoId={repoId}
                monitoring={displayMonitoring}
                canEditMonitoring={canEditMonitoring}
                onOpenMonitoringSettings={
                  monitoring && !monitoringLoading && !scopeLoading
                    ? () => onSettingsOpenChange(true)
                    : undefined
                }
              />

              {proposed && (
                <div className="df-repository-threat-model">
                  {securityContext}
                </div>
              )}
              {!proposed && !displayMonitoring && !monitoringUnknown ? (
                <section className="df-repository-report df-repository-setup border-token-border-light relative min-w-0 space-y-3 rounded-[12px] border p-4 text-[14px] leading-5 wrap-anywhere">
                  <h2 className={workbenchStyles.sectionTitle}>
                    <FormattedMessage
                      id="codexSecurity.workbench.repositories.setupHeading"
                      defaultMessage="Set up continuous monitoring"
                      description="Heading for an unmonitored repository."
                    />
                  </h2>
                  <p className={workbenchStyles.description}>
                    <FormattedMessage
                      id="codexSecurity.workbench.repositories.setupDescription"
                      defaultMessage="Configure continuous monitoring to review new commits and generate a threat model for this repository."
                      description="Explanation of repository monitoring setup."
                    />
                  </p>
                  {scopeLoading ? (
                    <Button color="outlineSurface" disabled>
                      <FormattedMessage
                        id="codexSecurity.workbench.repositories.setupHeading"
                        defaultMessage="Set up continuous monitoring"
                        description="Heading for an unmonitored repository."
                      />
                    </Button>
                  ) : (
                    <WorkbenchLink
                      color="outlineSurface"
                      to={continuousScanPath}
                      state={{ backgroundLocation: location }}
                    >
                      <FormattedMessage
                        id="codexSecurity.workbench.repositories.setupHeading"
                        defaultMessage="Set up continuous monitoring"
                        description="Heading for an unmonitored repository."
                      />
                    </WorkbenchLink>
                  )}
                </section>
              ) : null}
            </div>
          </div>
        ))}
    </section>
  );
}

function RepositoryNavigationLink({
  active,
  children,
  to,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  to: string;
  onClick?: () => void;
}) {
  const location = useLocation();
  return (
    <AppLink
      aria-current={active ? "page" : undefined}
      className={workbenchStyles.navigationTab}
      to={to}
      state={location.state}
      onClick={onClick}
    >
      {children}
    </AppLink>
  );
}
