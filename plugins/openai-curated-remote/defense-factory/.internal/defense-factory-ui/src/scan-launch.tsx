import { Book } from "@oai/ds/icons/book";
import { Pencil } from "@oai/ds/icons/pencil";
import { Plus } from "@oai/ds/icons/plus";
import { LoadingIndicator } from "@oai/ds/ui/indicator";
import { Select } from "@oai/ds/ui/select";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import { completeOnboardingAttempt, onboardingAttempt } from "./analytics";
import { useCloud } from "./app-context";
import { useSaveOnboarding } from "./save-onboarding";
import { NewScanAccess, planAllowsNewScans } from "./billing-plan-access";
import {
  FirstUseEnvironmentDetails,
  FirstUseGitHubProvider,
} from "./first-use-setup";
import { GithubConnectionSettings } from "./github-connection-settings";
import type {
  DefenseFactoryBootstrap,
  DefenseFactoryResponse,
} from "./contract";
import {
  ScanEnvironmentConfigField,
  type ConfigSelection,
} from "./scan-environment-config-field";
import { CommitScanAgentFields } from "./commit-scan-agent-fields";
import {
  ScanWorkflowFields,
  ScanWorkflowModelPicker,
  ScanAgentOptionsError,
} from "./scan-agent-model-fields";
import { isSpendingLimitValid } from "./spending-limit";
import {
  ContinuousScanAdvanced,
  DEFAULT_CONTINUOUS_SCAN_LOOKBACK_DAYS,
  type ContinuousScanDraft,
} from "./continuous-scan-fields";
import { loadRepositoryMonitoring } from "./continuous-scan-configuration";
import {
  getMonitoringHistoryDays,
  reconcileMonitoringLookback,
} from "./monitoring-history-options";
import {
  invalidateScanLists,
  onboardingDiscoveryKey,
  scanListQueries,
  scanQueryIdentityKey,
} from "./scan-list-queries";
import { ScanCreditNotice, ScanFundingError } from "./scan-credit-notice";
import {
  ScanLaunchErrorMessage,
  ScanLaunchErrorNotice,
} from "./scan-launch-error";
import { ScanSetupAlert, ScanSetupAlertPortal } from "./scan-setup-alerts";
import { ScanScheduleFields } from "./scan-schedule-fields";
import {
  replaceWorkflowSchedule,
  ScheduleReplacementError,
  useWorkflowScheduleScope,
  type WorkflowSchedule,
} from "./workflow-schedules";
import {
  parseRepositoryPaths,
  scheduleRepositoryPaths,
} from "./repository-path";
import {
  RepositoryScanScopeFields,
  type RepositoryScanScope,
} from "./repository-scan-scope";
import { scanCreditsExhausted } from "./security-billing-model";
import { useDebouncedValue } from "./use-debounced-value";
import { useRepositoryPathSource } from "./use-repository-path-source";
import { scanRepositoryOptions } from "./repository-catalog";
import { useRepositoryCatalog } from "./use-repository-catalog";
import {
  RepositoryAccess,
  RepositoryAccessFooter,
  useRepositoryAccessRefresh,
} from "./repository-access";
import { useScanWorkflowDefinition } from "./use-scan-workflow-definition";
import { openScanLaunchDraft, scanLaunchEntry } from "./scan-launch-draft";
import { requiresGithubAuthorization } from "./request-error";
import {
  connectGithub,
  DefenseFactoryRequestError,
  logSecurityEvent,
  openEnvironment,
  securityClient,
} from "./client";
import {
  getRepositoryConnectionState,
  loadRepositoryEnvironments,
  loadRepositoryEnvironmentConfigs,
  matchesRepositoryEnvironment,
  selectedRepositoryEnvironmentId,
  PUBLIC_GITHUB_CONNECTOR_ID,
} from "./repository-connector";
import { WorkbenchState } from "./workbench/layout";
import {
  WorkbenchButton as Button,
  WorkbenchLink,
  WorkbenchSearchInput,
} from "./workbench/controls";
import {
  type ScanOnboardingMode,
  ScanSetupFieldRow,
  ScanSetupForm,
  ScanSetupNotice,
  ScanSetupPage,
  ScanSetupRetryNotice,
  ScanMethodFields,
  type ScanSetupScope,
} from "./workbench/scan-setup-layout";
import { workbenchStyles } from "./workbench/styles";
import { WorkbenchIcon } from "./workbench/icons";
import {
  pathScopedWorkflowDefinition,
  retainWorkflowSelections,
  workflowStepConfigs,
  type WorkflowDefinition,
  type WorkflowSelections,
} from "./workflow-selection";

function selectedRepositoryKey(
  cloud: DefenseFactoryBootstrap,
  repoId: string,
  connectorId: string | undefined,
) {
  return [
    "repository",
    cloud.accountId,
    cloud.identity?.userId,
    repoId,
    connectorId,
    cloud.identity?.workspaceId,
  ] as const;
}

function RepositoryPickerIcon() {
  return <Book className="icon-sm" aria-hidden focusable="false" />;
}

function RepositoryPickerValue({ label }: { label: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <WorkbenchIcon name="githubSmall" />
      <span className="truncate">{label}</span>
    </span>
  );
}

type ScanLaunchProps = {
  onboarding?: ScanOnboardingMode;
  initialRepositoryId?: string;
  onStarted?: () => void;
  onAccepted?: (runId: string) => void;
  onSkip?: () => void;
};

type ScanAttempt = { key: string; id: string } | null;
type SelectedEnvironment = { key: string; id: string; created?: true } | null;
type ConfigChoice = { key: string; selection: ConfigSelection } | undefined;
type ScanLaunchDraft = {
  repoId: string;
  path: string;
  repositoryScope: RepositoryScanScope;
  scope: ScanSetupScope;
  scheduled: boolean;
  cron: string;
  timezone: string;
  workflowSelections: WorkflowSelections;
  monitoringDraft: ContinuousScanDraft;
  selectedEnvironment: SelectedEnvironment;
  configChoice: ConfigChoice;
  launchAttempt: ScanAttempt;
  scheduleAttempt: ScanAttempt;
};

export function ScanLaunch(props: ScanLaunchProps) {
  const [search] = useSearchParams();
  const cloud = useCloud();
  const scope = useWorkflowScheduleScope();
  const scheduleId = search.get("edit_schedule");
  const formKey = JSON.stringify([
    cloud.accountId,
    cloud.identity?.workspaceId,
    cloud.identity?.userId,
    scanLaunchEntry(search),
  ]);
  return (
    <NewScanAccess>
      {props.onboarding || !scope.enabled || !scheduleId ? (
        <ScanLaunchForm key={formKey} {...props} />
      ) : (
        <ScheduledScanEditor scheduleId={scheduleId} />
      )}
    </NewScanAccess>
  );
}

function ScheduledScanEditor({ scheduleId }: { scheduleId: string }) {
  const scope = useWorkflowScheduleScope();
  const key = [...scope.queryKey, "edit", scheduleId];
  const schedule = useQuery({
    queryKey: key,
    queryFn: () =>
      securityClient.request({
        operation: "workflow_schedule_get",
        parameters: { path: { schedule_id: scheduleId } },
      }),
    gcTime: 0,
    retry: false,
  });
  if (schedule.data) {
    return (
      <ScanLaunchForm
        key={JSON.stringify(key)}
        initialSchedule={schedule.data}
      />
    );
  }
  return (
    <ScanSetupPage editSchedule>
      <ScanSetupForm>
        {schedule.isError ? (
          <ScanSetupRetryNotice onRetry={() => void schedule.refetch()}>
            <FormattedMessage
              id="codexSecurity.scans.editSchedule.loadError"
              defaultMessage="Couldn’t load this schedule."
              description="Error when opening a scheduled scan for editing."
            />
          </ScanSetupRetryNotice>
        ) : (
          <WorkbenchState loading />
        )}
      </ScanSetupForm>
    </ScanSetupPage>
  );
}

function ScanLaunchForm({
  onboarding: onboardingMode = false,
  initialRepositoryId,
  onStarted,
  onAccepted,
  onSkip,
  initialSchedule,
}: ScanLaunchProps & { initialSchedule?: WorkflowSchedule }) {
  // Keep the revision that populated the form even if discovery refreshes mid-edit.
  const [editSchedule] = useState(initialSchedule);
  const editConflicts = useRef(0);
  const saved = editSchedule?.configuration;
  const cloud = useCloud();
  const onboarding = Boolean(onboardingMode);
  const guided = onboardingMode === "welcome";
  const saveOnboarding = useSaveOnboarding();
  const radioGroupId = useId();
  const repositorySearch = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const attemptContext = onboardingAttempt(cloud, onboarding);
  const onboardingAttemptId = attemptContext?.id;
  const onboardingViewed = useRef(false);
  const formViewed = useRef(new Set<ScanSetupScope>());
  useEffect(() => {
    if (!onboarding || !onboardingAttemptId || onboardingViewed.current) return;
    onboardingViewed.current = true;
    logSecurityEvent({
      name: "CodexSecuritySetupViewed",
      data: {
        securityCloudSurface: "plugin",
        onboardingFlowVersion: "1",
        onboardingAttemptId,
        githubConnected: cloud.githubConnected ?? undefined,
        entryPoint: "initial",
      },
    });
  }, [onboarding, onboardingAttemptId, cloud.githubConnected]);
  const logOnboardingAction = (
    actionId: "connect_github" | "scan_repository" | "skip",
  ) => {
    if (!onboarding || !onboardingAttemptId) return;
    logSecurityEvent({
      name: "CodexSecuritySetupActionSelected",
      data: {
        securityCloudSurface: "plugin",
        onboardingFlowVersion: "1",
        onboardingAttemptId,
        actionId,
      },
    });
  };
  const cache = useQueryClient();
  const intl = useIntl();
  const editEnvironmentLabel = intl.formatMessage({
    id: "defenseFactory.plugin.editEnvironment",
    defaultMessage: "Edit Environment",
    description: "Edit the selected Cloud environment.",
  });
  const createEnvironmentLabel = intl.formatMessage({
    id: "defenseFactory.plugin.createEnvironment",
    defaultMessage: "Create Environment",
    description: "Open the shared Cloud environment creation dialog.",
  });
  const customizeEnvironmentLabel = intl.formatMessage({
    id: "defenseFactory.plugin.customizeEnvironment",
    defaultMessage: "Customize",
    description:
      "Open Cloud environment setup with this repository selected, to customize the defaults before starting a scan.",
  });
  const navigate = useNavigate();
  const location = useLocation();
  const launchPrincipal = JSON.stringify(scanQueryIdentityKey(cloud));
  const workflowsAllowed = cloud.access === "allowed" && cloud.identity?.workflowsEnabled === true;
  const launchVisit = useRef<{ key: string } | null>(null);
  useLayoutEffect(() => {
    launchVisit.current = { key: location.key };
    return () => {
      launchVisit.current = null;
    };
  }, [location.key, launchPrincipal, workflowsAllowed]);
  const [search] = useSearchParams();
  const [draftSession] = useState(() =>
    !onboarding && !editSchedule
      ? openScanLaunchDraft<ScanLaunchDraft>(cache, cloud, search)
      : undefined,
  );
  const draft = draftSession?.initial;
  const clearDraft = () => draftSession?.clear();
  const assertCurrentDraft = () => {
    if (!mounted.current || (draftSession && !draftSession.isCurrent()))
      throw new Error(
        "The scan setup changed. Review the current setup before starting a scan.",
      );
  };
  const [repoId, setRepoId] = useState(
    draft?.repoId ??
      saved?.repo_id ??
      search.get("repo_id") ??
      initialRepositoryId ??
      "",
  );
  const savedPaths = useMemo(
    () => (saved ? scheduleRepositoryPaths(saved) : undefined),
    [saved],
  );
  const [path, setPath] = useState(
    () =>
      draft?.path ??
      (saved ? savedPaths ?? [] : search.getAll("path")).join("\n"),
  );
  const paths = parseRepositoryPaths(path);
  const [repositoryScope, setRepositoryScope] = useState<RepositoryScanScope>(
    () =>
      draft?.repositoryScope ??
      (savedPaths !== null && paths?.length === 0 ? "repository" : "paths"),
  );
  const [text, setText] = useState("");
  const repositoryAccessRefresh = useRepositoryAccessRefresh();
  const [repositoryPickerOpen, setRepositoryPickerOpen] = useState(false);
  const [scope, setScope] = useState<ScanSetupScope>(
    draft?.scope ??
      (!saved &&
      !onboarding &&
      (search.get("scope") === "diff" ||
        search.get("scan_type") === "continuous_scan")
        ? "diff"
        : "full-commit"),
  );
  const scheduleScope = useWorkflowScheduleScope();
  const [scheduled, setScheduled] = useState(draft?.scheduled ?? !!saved);
  const [cron, setCron] = useState(
    draft?.cron ?? saved?.cadence.cron_expression ?? "0 9 * * *",
  );
  const [timezone, setTimezone] = useState(
    () =>
      draft?.timezone ??
      (saved
        ? saved.cadence.timezone ?? "UTC"
        : Intl.DateTimeFormat().resolvedOptions().timeZone),
  );
  const schedulingAvailable =
    scheduleScope.enabled && !onboarding && scope === "full-commit";
  if (scheduled && !schedulingAvailable) setScheduled(false);
  const isScheduled = schedulingAvailable && scheduled;
  const cadenceReady = Boolean(cron.trim() && timezone.trim());
  const workflowIdentity = JSON.stringify([
    cloud.accountId,
    cloud.identity?.workspaceId,
    cloud.identity?.userId,
  ]);
  const repositoryDraftKey = JSON.stringify([workflowIdentity, repoId]);
  const [previousRepositoryDraftKey, setPreviousRepositoryDraftKey] =
    useState(repositoryDraftKey);
  if (repositoryDraftKey !== previousRepositoryDraftKey) {
    const choosingFirstRepository =
      guided &&
      previousRepositoryDraftKey === JSON.stringify([workflowIdentity, ""]);
    setPreviousRepositoryDraftKey(repositoryDraftKey);
    if (!choosingFirstRepository) {
      setPath("");
      setRepositoryScope("repository");
    }
  }
  const [previousWorkflowIdentity, setPreviousWorkflowIdentity] =
    useState(workflowIdentity);
  const [workflowSelections, setWorkflowSelections] =
    useState<WorkflowSelections>(
      () =>
        draft?.workflowSelections ??
        Object.fromEntries(
          Object.entries(saved?.steps ?? {}).map(([id, step]) => [
            id,
            step.agent
              ? {
                  model: step.agent.model,
                  reasoning_effort: step.agent.reasoning?.effort,
                }
              : step.variables ?? {},
          ]),
        ),
    );
  const [previousDefinition, setPreviousDefinition] =
    useState<WorkflowDefinition>();
  const debouncedText = useDebouncedValue(text.trim(), 300);
  const {
    connectorId,
    status: connectionStatus,
    canQuery,
  } = getRepositoryConnectionState(
    cloud,
    repoId,
    saved?.repo_connector_id,
    onboarding || cloud.githubConnected === false,
  );
  const usage = useQuery({
    queryKey: ["scan-usage", cloud.accountId, cloud.identity?.userId],
    queryFn: () => securityClient.request({ operation: "usage_get" }),
    enabled: cloud.billingEnabled === true && canQuery,
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
  const noScanCredits =
    cloud.billingEnabled === true &&
    canQuery &&
    !usage.isError &&
    scanCreditsExhausted(usage.data);
  const environmentKey = JSON.stringify([
    workflowIdentity,
    repoId,
    connectorId,
  ]);
  const allowEarliest = (cloud.scanLimits?.lookbackDays ?? -1) === -1;
  const initialMonitoringDraft: ContinuousScanDraft = {
    spendingLimitUsd: "",
    lookbackDays: DEFAULT_CONTINUOUS_SCAN_LOOKBACK_DAYS,
    notifications: [],
    attackConcerns: "",
    focusAreas: "",
    additionalContext: "",
  };
  const [monitoringDraftKey, setMonitoringDraftKey] = useState(environmentKey);
  const [monitoringDraft, setMonitoringDraft] = useState(
    draft?.monitoringDraft ?? initialMonitoringDraft,
  );
  const monitoringLookbackDays = reconcileMonitoringLookback(
    monitoringDraft.lookbackDays,
    getMonitoringHistoryDays(
      cloud.scanLimits,
      DEFAULT_CONTINUOUS_SCAN_LOOKBACK_DAYS,
    ),
    allowEarliest,
    DEFAULT_CONTINUOUS_SCAN_LOOKBACK_DAYS,
  );
  if (monitoringDraftKey !== environmentKey) {
    // Repository guidance and Slack recipients belong to this repository/user.
    setMonitoringDraftKey(environmentKey);
    setMonitoringDraft(initialMonitoringDraft);
  } else if (monitoringDraft.lookbackDays !== monitoringLookbackDays) {
    // Bootstrap can refresh while editing. Keep the selected and submitted
    // cutoff available without discarding guidance or notification recipients.
    setMonitoringDraft({
      ...monitoringDraft,
      lookbackDays: monitoringLookbackDays,
    });
  }
  const canConfigureNotifications = cloud.notifications?.canConfigure === true;
  const invalidNotificationRule = canConfigureNotifications
    ? monitoringDraft.notifications.find(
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
  const [selectedEnvironment, setSelectedEnvironment] =
    useState<SelectedEnvironment>(
      draft?.selectedEnvironment ??
        (saved ? { key: environmentKey, id: saved.environment_id } : null),
    );
  // Switching timing modes must preserve each operation's ambiguous retry key.
  const [launchAttempt, setLaunchAttempt] = useState<ScanAttempt>(
    draft?.launchAttempt ?? null,
  );
  const [scheduleAttempt, setScheduleAttempt] = useState<ScanAttempt>(
    draft?.scheduleAttempt ?? null,
  );
  const workflowDefinition = useScanWorkflowDefinition(
    canQuery && scope === "full-commit",
    isScheduled || scope === "diff" ? "cron" : "demand",
    saved?.workflow_id,
  );
  // Keep saved paths visible even if the workflow's current capabilities changed.
  const showPathScope =
    workflowDefinition.isSuccess &&
    (workflowDefinition.data.supports_path_scope === true ||
      savedPaths === null ||
      !!savedPaths?.length);
  const effectiveRepositoryScope = showPathScope
    ? repositoryScope
    : "repository";
  const selectedPaths =
    effectiveRepositoryScope === "paths" ? (paths ?? []) : [];
  const pathSource = useRepositoryPathSource({
    repoId,
    connectorId,
    paths,
    enabled:
      canQuery &&
      scope === "full-commit" &&
      effectiveRepositoryScope === "paths",
  });
  const pathIsValid =
    effectiveRepositoryScope !== "paths" ||
    (paths !== null && paths.length > 0 && pathSource.valid);
  const selectedDefinition = useMemo(
    () =>
      effectiveRepositoryScope === "paths"
        ? pathScopedWorkflowDefinition(workflowDefinition.data)
        : workflowDefinition.data,
    [effectiveRepositoryScope, workflowDefinition.data],
  );
  if (
    workflowIdentity !== previousWorkflowIdentity ||
    selectedDefinition !== previousDefinition
  ) {
    setPreviousWorkflowIdentity(workflowIdentity);
    setPreviousDefinition(selectedDefinition);
    // Keep choices while another trigger's definition loads, then revalidate
    // them against its options. Choices never cross account boundaries.
    setWorkflowSelections(
      workflowIdentity !== previousWorkflowIdentity
        ? {}
        : selectedDefinition
          ? retainWorkflowSelections(selectedDefinition, workflowSelections)
          : workflowSelections,
    );
  }
  const workflowSteps = workflowStepConfigs(
    selectedDefinition,
    workflowSelections,
  );
  const resolvedLaunchWorkflowKey = JSON.stringify([
    effectiveRepositoryScope,
    selectedPaths,
    workflowSteps,
  ]);
  const [launchWorkflowKey, setLaunchWorkflowKey] = useState(
    resolvedLaunchWorkflowKey,
  );
  // A timing change loads a different definition. Its temporary absence must
  // not discard an ambiguous launch error; resolved request changes still do.
  if (selectedDefinition && launchWorkflowKey !== resolvedLaunchWorkflowKey) {
    setLaunchWorkflowKey(resolvedLaunchWorkflowKey);
  }
  const workflowReady =
    workflowSteps != null &&
    !workflowDefinition.isError &&
    !workflowDefinition.isPlaceholderData;
  // Browsing and the selected repository have independent freshness. Closing a
  // selected picker must not restart discovery when Select clears its search.
  const {
    repositories,
    connectorIds,
    dataUpdatedAt: repositoriesUpdatedAt,
    error: repositoriesError,
    isError: repositoriesFailed,
    isPending: repositoriesPending,
    fetchNextPage,
    hasNextPage,
    isFetching: repositoriesFetching,
    isFetchNextPageError: repositoriesNextPageError,
    refetch: refreshRepositories,
    failedConnections,
  } = useRepositoryCatalog(
    debouncedText,
    (!onboarding || canQuery) && (guided || !repoId || repositoryPickerOpen),
  );
  const canBrowseRepositories =
    (!onboarding || canQuery) && connectorIds.length > 0;
  const {
    data: selectedRepository,
    error: selectedRepositoryError,
    isFetching: selectedRepositoryFetching,
    refetch: refreshSelectedRepository,
  } = useQuery({
    queryKey: selectedRepositoryKey(cloud, repoId, connectorId),
    queryFn: () =>
      securityClient.request({
        operation: "github_get",
        parameters: {
          path: { repo_id: repoId },
          query: { connector_id: connectorId },
        },
      }),
    // Stay subscribed even when the catalog contains this repository: explicit
    // access refresh must revalidate this selection, including revoked access.
    enabled: canQuery && !!repoId,
    staleTime: 60_000,
    retry: (count, error) => count < 1 && !requiresGithubAuthorization(error),
  });
  const repositoryPickerFetching =
    selectedRepositoryFetching ||
    ((guided || !repoId || repositoryPickerOpen) && repositoriesFetching);
  const repository = selectedRepository;
  const { options: repositoryOptions, exactFullName } = scanRepositoryOptions(
    repositories,
    repository,
    text,
    connectorIds.length > 1,
    intl.locale,
  );
  const searchIsCurrent = debouncedText === text.trim();
  const hasMoreRepositories =
    canBrowseRepositories &&
    searchIsCurrent &&
    !!hasNextPage &&
    !exactFullName &&
    !repositoriesFailed;
  const repositoryLookupError = selectedRepositoryError;
  const repositoryFailures = [
    ...failedConnections,
    ...(repositoryLookupError
      ? [{ connectorId, error: repositoryLookupError }]
      : []),
  ];
  const repositoryReady =
    !!repository &&
    !selectedRepositoryFetching &&
    !repositoryFailures.some(
      (failure) =>
        (failure.connectorId ?? PUBLIC_GITHUB_CONNECTOR_ID) ===
        (connectorId ?? PUBLIC_GITHUB_CONNECTOR_ID),
    );
  const showScanParameters =
    !onboarding || (guided ? repositoryReady : !!repository);
  const repositoryRetryError = repositoryFailures.some(
    ({ error }) => !requiresGithubAuthorization(error),
  );
  const configScope =
    cloud.scanEnvironmentSelectionEnabled === true &&
    scope === "full-commit" &&
    effectiveRepositoryScope === "repository" &&
    !isScheduled;
  const configCatalog = useQuery({
    queryKey: ["scan-environment-configs", environmentKey],
    queryFn: () => loadRepositoryEnvironmentConfigs(securityClient, repoId),
    enabled: canQuery && !!repoId && configScope,
    staleTime: 60_000,
  });
  const [configChoice, setConfigChoice] = useState<ConfigChoice>(
    draft?.configChoice,
  );
  useLayoutEffect(() => {
    const latest = draftSession?.activate();
    if (!latest) return;
    setLaunchAttempt(latest.launchAttempt);
    setScheduleAttempt(latest.scheduleAttempt);
    setSelectedEnvironment(latest.selectedEnvironment);
  }, [draftSession]);
  useEffect(() => {
    draftSession?.save({
      repoId,
      path,
      repositoryScope,
      scope,
      scheduled,
      cron,
      timezone,
      workflowSelections,
      monitoringDraft,
      selectedEnvironment,
      configChoice,
      launchAttempt,
      scheduleAttempt,
    });
  }, [
    draftSession,
    repoId,
    path,
    repositoryScope,
    scope,
    scheduled,
    cron,
    timezone,
    workflowSelections,
    monitoringDraft,
    selectedEnvironment,
    configChoice,
    launchAttempt,
    scheduleAttempt,
  ]);
  const configSelection: ConfigSelection =
    configChoice?.key === environmentKey
      ? configChoice.selection
      : { mode: "automatic" };
  const useConfigs = configScope;
  const selectedConfigId =
    configSelection.mode === "existing"
      ? configSelection.id
      : configSelection.mode === "automatic"
        ? configCatalog.data?.automatic_environment_id
        : undefined;
  const launchConfigId =
    useConfigs &&
    !configCatalog.isError &&
    configCatalog.data?.environments.some(({ id }) => id === selectedConfigId)
      ? selectedConfigId
      : undefined;
  const configSelectionUnavailable =
    useConfigs &&
    (configCatalog.isPending ||
      (configSelection.mode !== "new" && configCatalog.isError) ||
      (configSelection.mode === "existing" && !launchConfigId));
  const environmentsQueryKey = [
    "environments",
    cloud.accountId,
    cloud.identity?.workspaceId,
    cloud.identity?.userId,
    repoId,
    connectorId,
  ];
  const {
    data: environments,
    error: environmentError,
    isPending: environmentsPending,
    isFetching: environmentsFetching,
    refetch: refreshEnvironments,
  } = useQuery({
    queryKey: environmentsQueryKey,
    queryFn: () =>
      loadRepositoryEnvironments(securityClient, repoId, connectorId),
    enabled: canQuery && !!repoId,
    staleTime: 60_000,
  });
  const {
    data: configurations,
    error: configurationError,
    isPending: configurationsPending,
    refetch: refreshConfiguration,
  } = useQuery({
    queryKey: [
      "launch-monitoring",
      repoId,
      cloud.accountId,
      cloud.identity?.userId,
      scope === "diff",
    ],
    queryFn: () =>
      loadRepositoryMonitoring(securityClient, repoId, scope === "diff"),
    enabled: canQuery && !!repoId,
    staleTime: 15_000,
  });
  const existingConfiguration = configurations?.items.find(
    (configuration) => configuration.scan_input.repo_id === repoId,
  );
  const deletedConfiguration = configurations?.deletedConfiguration;
  const canRestoreConfiguration =
    !!deletedConfiguration &&
    (cloud.identity?.isAdmin ||
      deletedConfiguration.owner_id === cloud.identity?.userId ||
      deletedConfiguration.permissions?.can_write);
  const monitoringLimit = cloud.scanLimits?.count ?? -1;
  const monitoringQuotaExhausted =
    !existingConfiguration &&
    !deletedConfiguration &&
    monitoringLimit >= 0 &&
    configurations?.quota_used != null &&
    configurations.quota_used >= monitoringLimit;
  // Monitoring suggests a default environment; it must not block a one-time scan.
  const configuredEnvironmentId =
    configurations?.items[0]?.scan_input.environment_id;
  const environmentsReady =
    !environmentsPending && !environmentsFetching && !environmentError;
  const createdEnvironmentId =
    selectedEnvironment?.key === environmentKey && selectedEnvironment.created
      ? selectedEnvironment.id
      : undefined;
  const chosenEnvironmentId =
    selectedEnvironment?.key === environmentKey
      ? selectedEnvironment.id
      : undefined;
  const environmentId =
    createdEnvironmentId ??
    (saved
      ? environments?.find(
          (environment) => environment.id === chosenEnvironmentId,
        )?.id
      : selectedRepositoryEnvironmentId(
          environments,
          chosenEnvironmentId,
          configuredEnvironmentId,
          // The config picker owns setup in the new flow; the launch API still
          // requires a repository-matching Cloud environment for authorization.
          useConfigs ? environments?.[0]?.id : undefined,
        ));
  const canEditEnvironment =
    environmentsReady &&
    environments?.find((environment) => environment.id === environmentId)
      ?.permissions?.can_write === true;
  // Keep a successful creation usable if the scan fails and discovery has not refreshed.
  const environmentReady = environmentId
    ? environmentsReady || environmentId === createdEnvironmentId
    : !saved && environmentsReady && environments?.length === 0;

  async function prepareEnvironment(): Promise<string> {
    if (environmentId) return environmentId;
    const created = await securityClient
      .request({
        operation: "environments_create_default",
        parameters: {
          path: { repo_id: repoId },
          query: { connector_id: connectorId },
        },
      })
      .catch((error: unknown) => {
        // Another caller may have created environments while this form was open.
        void refreshEnvironments();
        throw error;
      });
    logSecurityEvent({
      name: "CodexSecurityEnvironmentSaved",
      data: {
        action: "automatic_create",
        repoConnectorId: connectorId,
        environmentId: created.id,
        repoId,
        onboardingAttemptId,
      },
    });
    const selection = {
      key: environmentKey,
      id: created.id,
      created: true as const,
    };
    setSelectedEnvironment(selection);
    draftSession?.patch({ selectedEnvironment: selection });
    void refreshEnvironments();
    return created.id;
  }
  const {
    mutate: editEnvironment,
    error: editorError,
    isPending: editing,
  } = useMutation({
    mutationFn: async (id?: string) => {
      if (!environmentsReady)
        throw new Error("Wait for compatible Cloud environments to load");
      const result = await openEnvironment(
        id,
        repository
          ? {
              id: repository.id,
              fullName: repository.repository_full_name,
              githubConnectorId: connectorId,
            }
          : undefined,
      );
      return { ...result, key: environmentKey };
    },
    onSuccess: (result, id) => {
      if (result.key !== environmentKey) return;
      const environment =
        result.environment?.id === result.environmentId &&
        matchesRepositoryEnvironment(result.environment, repoId, connectorId)
          ? result.environment
          : undefined;
      if (environment) {
        // An older read must not replace the server's successful save response.
        void cache.cancelQueries({
          queryKey: environmentsQueryKey,
          exact: true,
        });
        cache.setQueryData<DefenseFactoryResponse<"environments_list">>(
          environmentsQueryKey,
          (previous = []) => [
            ...previous.filter((item) => item.id !== environment.id),
            environment,
          ],
        );
      }
      if (result.environmentId) {
        // Saving can fix the rejected settings without changing the environment ID.
        resetLaunch();
        setSelectedEnvironment({
          key: environmentKey,
          id: result.environmentId,
          created: id == null && environment != null ? true : undefined,
        });
      }
      const refresh = Promise.all([
        refreshEnvironments(),
        cache.invalidateQueries({
          queryKey: scanListQueries(securityClient, cloud).environments()
            .queryKey,
        }),
      ]);
      // Older hosts return only the ID, so discovery still supplies its metadata.
      if (!environment) return refresh;
    },
  });
  const {
    mutate: connect,
    error: connectionError,
    isPending: connecting,
    variables: connectingConnectorId,
  } = useMutation({
    // Drop the failed setup attempt when a check confirms the connection.
    mutationKey: ["connect-github", connectionStatus],
    mutationFn: (requestedConnectorId: string | undefined) => {
      if (!requestedConnectorId)
        throw new Error("GitHub connection is not available");
      logOnboardingAction("connect_github");
      return connectGithub(requestedConnectorId);
    },
    onSuccess: async (result) => {
      await cache.invalidateQueries({ queryKey: ["bootstrap"] });
      if (!result.didConnect && cloud.githubConnected === false) return;
      await Promise.all([
        refreshRepositories(),
        ...(repoId ? [refreshSelectedRepository(), refreshEnvironments()] : []),
      ]);
      if (result.didConnect) resetLaunch();
    },
  });
  const {
    mutate: launch,
    error: launchError,
    isPending: launching,
    reset: resetLaunch,
  } = useMutation({
    // Clear a failed attempt when the user changes the request. Automatic
    // environment creation must not detach an in-flight launch from its result.
    mutationKey: [
      "launch-scan",
      environmentKey,
      scope,
      launchWorkflowKey,
      createdEnvironmentId ? null : (environmentId ?? null),
      configSelection,
      launchConfigId,
    ],
    mutationFn: async () => {
      const visit = launchVisit.current;
      if (visit?.key !== location.key)
        throw new Error(
          "Reopen New scan in the active workspace before continuing.",
        );
      if (configSelectionUnavailable) {
        throw new Error(
          "This environment is no longer available. Choose another environment.",
        );
      }
      if (!pathIsValid)
        throw new Error(
          "Correct the folder or file paths before starting a scan.",
        );
      if (
        !repository ||
        !repositoryReady ||
        !canQuery ||
        !environmentReady ||
        connecting
      )
        throw new Error("Choose a repository and compatible Cloud environment");
      if (!workflowReady || workflowSteps == null)
        throw new Error("Choose the workflow model and reasoning effort");
      logOnboardingAction("scan_repository");
      logSecurityEvent({
        name: "CodexSecurityScanSubmitted",
        data: {
          onboardingAttemptId,
          scanMode: "one_time",
          scanScope: "full-commit",
          repoConnectorId: connectorId,
          hasAdditionalContext: false,
          repoId: repository.id,
          environmentId: environmentId || undefined,
          models: Object.values(workflowSteps).flatMap((step) => {
            const model = step.agent?.model ?? step.variables?.model;
            return model ? [model] : [];
          }),
          reasoningEfforts: Object.values(workflowSteps).flatMap((step) => {
            const effort =
              step.agent?.reasoning?.effort ?? step.variables?.reasoning_effort;
            return effort ? [effort] : [];
          }),
        },
      });
      const bootstrapKey = ["bootstrap"];
      const hostHadBootstrap = cache.getQueryState(bootstrapKey) !== undefined;
      const launchEnvironmentId = await prepareEnvironment();
      // Environment preparation can outlive this visit or an account switch.
      // Wait for a host refresh already in progress before authorizing the paid run.
      if (cache.getQueryState(bootstrapKey)?.fetchStatus === "fetching") {
        await cache.refetchQueries(
          { queryKey: bootstrapKey, exact: true },
          { cancelRefetch: false },
        );
      }
      const bootstrap =
        cache.getQueryState<DefenseFactoryBootstrap>(bootstrapKey);
      // Standalone scan screens receive their authorized context directly from the host.
      const active = bootstrap ? bootstrap.data : cloud;
      if (
        launchVisit.current !== visit ||
        ((hostHadBootstrap || bootstrap) && bootstrap?.status !== "success") ||
        !active ||
        active.access !== "allowed" ||
        !planAllowsNewScans(active.billingAccess) ||
        !active.identity?.workflowsEnabled ||
        JSON.stringify(scanQueryIdentityKey(active)) !== launchPrincipal
      ) {
        throw new Error(
          "Reopen New scan in the active workspace before continuing.",
        );
      }
      assertCurrentDraft();
      const key = JSON.stringify([
        launchConfigId,
        cloud.accountId,
        cloud.identity?.workspaceId,
        cloud.identity?.userId,
        repoId,
        connectorId,
        launchEnvironmentId,
        workflowSteps,
        selectedPaths,
      ]);
      const idempotencyKey =
        launchAttempt?.key === key ? launchAttempt.id : crypto.randomUUID();
      // An ambiguous response must retry the same launch rather than creating another paid scan.
      const attempt = { key, id: idempotencyKey };
      setLaunchAttempt(attempt);
      draftSession?.patch({ launchAttempt: attempt });
      const run = await securityClient.request({
        operation: "workflow_launch",
        requestBody: {
          workflow_id: "codex-security.security-scan",
          repo_id: repository.id,
          repo_connector_id: connectorId,
          environment_id: launchEnvironmentId,
          ...(launchConfigId ? { environment_config_id: launchConfigId } : {}),
          idempotency_key: idempotencyKey,
          steps: workflowSteps,
          ...(selectedPaths.length ? { scope: { paths: selectedPaths } } : {}),
        },
      });
      logSecurityEvent({
        name: "CodexSecurityRepositoryScanStarted",
        data: {
          onboardingAttemptId,
          repoId: repository.id,
          runId: run.run_id,
          workflowId: run.workflow_id,
          scanKind: "repository_scan",
          repoConnectorId: connectorId,
          models: Object.values(workflowSteps).flatMap((step) => {
            const model = step.agent?.model ?? step.variables?.model;
            return model ? [model] : [];
          }),
          reasoningEfforts: Object.values(workflowSteps).flatMap((step) => {
            const effort =
              step.agent?.reasoning?.effort ?? step.variables?.reasoning_effort;
            return effort ? [effort] : [];
          }),
          environmentId: launchEnvironmentId,
        },
      });
      return run;
    },
    onSuccess: (run) => {
      const ownsDraft = !draftSession || draftSession.isCurrent();
      clearDraft();
      if (
        cloud.overviewEnabled &&
        cloud.onboarding &&
        cloud.onboarding.status !== "completed"
      ) {
        saveOnboarding("completed");
      }
      // A directly accepted scan supersedes an in-flight or cached empty result.
      for (const queryKey of [
        onboardingDiscoveryKey(cloud),
        onboardingDiscoveryKey(cloud, "welcome"),
      ]) {
        void cache.cancelQueries({ queryKey, exact: true });
        cache.setQueryData<DefenseFactoryResponse<"onboarding_discovery">>(
          queryKey,
          (previous) =>
            previous?.status === "disabled"
              ? previous
              : { status: "ready", has_scans: true },
        );
      }
      void invalidateScanLists(cache, cloud, true);
      if (!mounted.current || !ownsDraft) return;
      if (
        onboarding &&
        onboardingAttemptId &&
        completeOnboardingAttempt(cloud)
      ) {
        logSecurityEvent({
          name: "CodexSecurityInitialScanAccepted",
          data: {
            securityCloudSurface: "plugin",
            onboardingFlowVersion: "1",
            onboardingAttemptId,
            scanMode: "one_time",
            runId: run.run_id,
          },
        });
      }
      onStarted?.();
      if (onAccepted) {
        onAccepted(run.run_id);
        return;
      }
      void navigate({
        pathname: `/runs/${encodeURIComponent(run.run_id)}`,
        search: onboarding ? "?onboarding=1" : "",
      });
    },
  });
  const {
    mutate: createSchedule,
    error: scheduleError,
    isPending: creatingSchedule,
    reset: resetSchedule,
  } = useMutation({
    mutationFn: async () => {
      scheduleScope.assertCurrentScope();
      if (!pathIsValid)
        throw new Error(
          "Correct the folder or file paths before scheduling a scan.",
        );
      if (
        !isScheduled ||
        !cadenceReady ||
        !repository ||
        !canQuery ||
        !environmentReady ||
        !workflowReady ||
        !workflowSteps
      )
        throw new Error(
          "Choose a repository, environment, workflow settings, and cadence",
        );
      const launchEnvironmentId = await prepareEnvironment();
      assertCurrentDraft();
      scheduleScope.assertCurrentScope();
      const configuration = {
        workflow_id: saved?.workflow_id ?? "codex-security.security-scan",
        repo_id: repository.id,
        repo_connector_id: saved ? saved.repo_connector_id : connectorId,
        environment_id: launchEnvironmentId,
        steps: workflowSteps,
        ...(selectedPaths.length ? { scope: { paths: selectedPaths } } : {}),
        cron_expression: cron.trim(),
        timezone: timezone.trim(),
      };
      if (editSchedule) {
        // A retry from a reopened drawer must not create a second replacement.
        const editKey = `edit:${editSchedule.schedule_id}:${editSchedule.revision}`;
        const replacement = await replaceWorkflowSchedule(
          editSchedule,
          configuration,
          editKey,
          scheduleScope.assertCurrentScope,
          (receipt) =>
            cache.setQueryData<WorkflowSchedule[]>(
              scheduleScope.queryKey,
              (previous = []) => [
                ...previous.filter(
                  (item) => item.schedule_id !== receipt.schedule_id,
                ),
                receipt,
              ],
            ),
          editConflicts,
        );
        scheduleScope.assertCurrentScope();
        return replacement;
      }
      const key = JSON.stringify(["schedule", workflowIdentity, configuration]);
      const idempotencyKey =
        scheduleAttempt?.key === key ? scheduleAttempt.id : crypto.randomUUID();
      const attempt = { key, id: idempotencyKey };
      setScheduleAttempt(attempt);
      draftSession?.patch({ scheduleAttempt: attempt });
      const schedule = await securityClient.request({
        operation: "workflow_schedule_create",
        requestBody: {
          ...configuration,
          enabled: true,
          idempotency_key: idempotencyKey,
        },
      });
      scheduleScope.assertCurrentScope();
      return schedule;
    },
    onSuccess: (schedule) => {
      const ownsDraft = !draftSession || draftSession.isCurrent();
      clearDraft();
      // Preserve the receipt while discovery catches up with this write.
      cache.setQueryData<WorkflowSchedule[]>(
        scheduleScope.queryKey,
        (previous = []) => [
          ...previous.filter(
            (item) =>
              item.schedule_id !== schedule.schedule_id &&
              item.schedule_id !== editSchedule?.schedule_id,
          ),
          schedule,
        ],
      );
      void cache.invalidateQueries({
        queryKey: scheduleScope.queryKey,
        exact: true,
      });
      if (!mounted.current || !ownsDraft) return;
      void navigate(
        `/repositories/${encodeURIComponent(schedule.configuration.repo_id)}`,
        { replace: !!editSchedule },
      );
    },
    onError: () => {
      if (editSchedule)
        void cache.invalidateQueries({
          queryKey: scheduleScope.queryKey,
          exact: true,
        });
    },
  });
  const scopeError = isScheduled ? scheduleError : launchError;
  const serverInvalidScope =
    effectiveRepositoryScope === "paths" &&
    scopeError instanceof DefenseFactoryRequestError &&
    scopeError.scanLaunchFailure === "invalid_scope";
  const {
    mutate: createMonitoring,
    error: monitoringCreateError,
    isPending: creatingMonitoring,
  } = useMutation({
    mutationFn: async () => {
      if (
        !repository ||
        !repositoryReady ||
        connecting ||
        !cloud.identity ||
        !canQuery ||
        !environmentReady ||
        configurationError ||
        invalidNotificationRule ||
        !isSpendingLimitValid(monitoringDraft.spendingLimitUsd)
      )
        throw new Error("Choose a repository and Cloud environment");

      logSecurityEvent({
        name: "CodexSecurityScanSubmitted",
        data: {
          onboardingAttemptId,
          scanMode: "on_commit",
          scanScope: "diff",
          repoConnectorId: connectorId,
          repoId: repository.id,
          environmentId: environmentId || undefined,
          models: [],
          reasoningEfforts: [],
          hasAttackConcerns: monitoringDraft.attackConcerns.trim().length > 0,
          hasFocusAreas: monitoringDraft.focusAreas.trim().length > 0,
          hasAdditionalContext:
            monitoringDraft.additionalContext.trim().length > 0,
        },
      });
      // A fresh authorized lookup prevents a stale picker from creating a
      // second continuous configuration for the same repository.
      const current = await loadRepositoryMonitoring(
        securityClient,
        repository.id,
        true,
      );
      if (current.deletedConfiguration)
        return {
          kind: "deleted" as const,
          configuration: current.deletedConfiguration,
        };
      const existing = current.items.find(
        (configuration) => configuration.scan_input.repo_id === repository.id,
      );
      if (existing)
        return { kind: "existing" as const, configuration: existing };
      if (
        monitoringLimit >= 0 &&
        current.quota_used != null &&
        current.quota_used >= monitoringLimit
      )
        throw new Error("The continuous scanning limit has been reached");

      const monitoringEnvironmentId = await prepareEnvironment();
      assertCurrentDraft();
      const configuration = await securityClient.request({
        operation: "monitoring_create",
        requestBody: {
          environment_id: monitoringEnvironmentId,
          repo_id: repository.id,
          repo_url: repository.clone_url,
          repo_connector_id: connectorId,
          owner_id: cloud.identity.userId,
          scan_type: "continuous_scan",
          state: "enabled",
          lookback_days: monitoringDraft.lookbackDays,
          spending_limit_usd: monitoringDraft.spendingLimitUsd || null,
          share_targets: [],
          notification_rules: canConfigureNotifications
            ? monitoringDraft.notifications.map((rule) => ({
                ...rule,
                destinations: rule.destinations.map(
                  ({ slack_team_id, channel_id }) => ({
                    destination_type: "slack_channel" as const,
                    slack_team_id,
                    channel_id,
                  }),
                ),
              }))
            : undefined,
          maintainer_attack_concerns:
            monitoringDraft.attackConcerns.trim() === ""
              ? null
              : monitoringDraft.attackConcerns,
          maintainer_focus_areas:
            monitoringDraft.focusAreas.trim() === ""
              ? null
              : monitoringDraft.focusAreas,
          maintainer_additional_context:
            monitoringDraft.additionalContext.trim() === ""
              ? null
              : monitoringDraft.additionalContext,
        },
      });
      return { kind: "created" as const, configuration };
    },
    onSuccess: async (result) => {
      if (result.kind === "deleted") {
        // A deletion since the form loaded requires an explicit Restore action.
        await refreshConfiguration();
        return;
      }
      const ownsDraft = !draftSession || draftSession.isCurrent();
      clearDraft();
      const savedRepoId = result.configuration.scan_input.repo_id;
      if (result.kind === "created") {
        logSecurityEvent({
          name: "CodexSecurityMonitoringSettingsSaved",
          data: {
            repoId: savedRepoId,
            scanEnabled: true,
            isNewConfig: true,
            scanConfigurationId: result.configuration.id,
            lookbackDays:
              "lookback_days" in result.configuration.scan_input
                ? (result.configuration.scan_input.lookback_days ?? undefined)
                : undefined,
            editorCount: result.configuration.share_targets?.length ?? 0,
            editorsAddedCount: result.configuration.share_targets?.length ?? 0,
            editorsRemovedCount: 0,
          },
        });
      }
      await Promise.all([
        invalidateScanLists(cache, cloud, true),
        cache.invalidateQueries({
          queryKey: ["launch-monitoring", savedRepoId],
        }),
        cache.invalidateQueries({ queryKey: ["monitoring-metadata"] }),
        cache.invalidateQueries({
          queryKey: ["repository-monitoring", savedRepoId],
        }),
      ]);
      if (!mounted.current || !ownsDraft) return;
      void navigate(`/repositories/${encodeURIComponent(savedRepoId)}`);
    },
  });
  const {
    mutate: restoreMonitoring,
    error: restoreError,
    isPending: restoringMonitoring,
  } = useMutation({
    // A failed restore must not leave a retry action for a different configuration.
    mutationKey: [
      "restore-monitoring",
      environmentKey,
      deletedConfiguration?.hid || deletedConfiguration?.id,
    ],
    mutationFn: () => {
      if (!deletedConfiguration || !canRestoreConfiguration)
        throw new Error(
          "This configuration cannot be restored by the current user",
        );
      return securityClient.request({
        operation: "monitoring_recover",
        parameters: {
          path: { id: deletedConfiguration.hid || deletedConfiguration.id },
        },
      });
    },
    onSuccess: async (configuration) => {
      const ownsDraft = !draftSession || draftSession.isCurrent();
      clearDraft();
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["launch-monitoring"] }),
        cache.invalidateQueries({ queryKey: ["deleted-monitoring"] }),
        cache.invalidateQueries({ queryKey: ["monitoring-metadata"] }),
        cache.invalidateQueries({
          queryKey: ["repository-monitoring", configuration.scan_input.repo_id],
        }),
      ]);
      if (!mounted.current || !ownsDraft) return;
      void navigate(
        `/repositories/${encodeURIComponent(configuration.scan_input.repo_id)}`,
      );
    },
  });
  const showConnectionRecovery =
    onboarding && connectionStatus === "connect" && !!connectionError;
  const reconnectConnectorIds = [
    ...new Set([
      ...repositoryFailures
        .filter(({ error }) => requiresGithubAuthorization(error))
        .map(({ connectorId }) => connectorId ?? PUBLIC_GITHUB_CONNECTOR_ID),
      // Launch can require fresh authorization even after repository reads succeed.
      ...(requiresGithubAuthorization(launchError) ||
      (launchError instanceof DefenseFactoryRequestError &&
        launchError.code === "no_github_connection")
        ? [connectorId ?? PUBLIC_GITHUB_CONNECTOR_ID]
        : []),
    ]),
  ];
  const fundingErrorCode =
    launchError instanceof DefenseFactoryRequestError
      ? launchError.code
      : undefined;
  const isSubmitting =
    launching || creatingSchedule || creatingMonitoring || restoringMonitoring;
  const isFundingError =
    fundingErrorCode === "insufficient_scan_balance" ||
    fundingErrorCode === "scan_funds_held";
  const isBusy = isSubmitting || editing;
  const scanSettingsDisabled = isBusy || (!onboarding && !repoId);
  const isCommitMonitoring = scope === "diff";
  useEffect(() => {
    if (formViewed.current.has(scope)) return;
    formViewed.current.add(scope);
    logSecurityEvent({
      name: "CodexSecurityScanFormViewed",
      data: {
        onboardingAttemptId,
        scanMode: isCommitMonitoring ? "on_commit" : "one_time",
        scanScope: isCommitMonitoring ? "diff" : "full-commit",
        repoId: repoId || undefined,
        repoConnectorId: connectorId,
        environmentId: environmentId || undefined,
      },
    });
  }, [
    onboardingAttemptId,
    scope,
    isCommitMonitoring,
    repoId,
    connectorId,
    environmentId,
  ]);
  if (editSchedule && scheduleError instanceof ScheduleReplacementError) {
    return (
      <ScanSetupPage editSchedule>
        <ScanSetupForm>
          <ScanSetupAlert>
            <FormattedMessage
              id="codexSecurity.scans.editSchedule.partial"
              defaultMessage="The edit was only partially completed. Close this drawer and check Recurring scans before making more changes."
              description="A paused replacement exists, but deleting the old schedule or resuming the replacement could not be confirmed."
            />
          </ScanSetupAlert>
        </ScanSetupForm>
      </ScanSetupPage>
    );
  }
  const invalidSchedule =
    scheduleError instanceof DefenseFactoryRequestError &&
    scheduleError.category === "invalid_argument" &&
    !serverInvalidScope;
  const pathFields = !isCommitMonitoring && showPathScope && (
    <RepositoryScanScopeFields
      source={pathSource}
      dialog={!onboarding || guided}
      value={repositoryScope}
      onChange={(value) => {
        setRepositoryScope(value);
        resetLaunch();
        resetSchedule();
      }}
      path={path}
      onPathChange={(value) => {
        setPath(value);
        resetLaunch();
        resetSchedule();
      }}
      disabled={scanSettingsDisabled}
      serverInvalid={serverInvalidScope || (savedPaths === null && !path)}
    />
  );
  const updateWorkflowSelection = (
    stepId: string,
    field: string,
    value: string,
  ) =>
    setWorkflowSelections((previous) => ({
      ...previous,
      [stepId]: { ...previous[stepId], [field]: value },
    }));
  const guidedRepositoryOptions = guided
    ? repositoryOptions.filter(
        (option) => searchIsCurrent && Number.isFinite(option.rank),
      )
    : [];
  const selectionOutsideSearch =
    guided &&
    !!repository &&
    searchIsCurrent &&
    !guidedRepositoryOptions.some((option) => option.value === repoId);
  const showGuidedAccessHelp =
    searchIsCurrent &&
    !repositoriesPending &&
    !repositoriesFetching &&
    (guidedRepositoryOptions.length === 0 ||
      !!repositoriesError ||
      !!repositoryLookupError);
  const chooseRepository = (value: string) => {
    const selected = repositories.find((item) => item.id === value);
    const selectedConnectorId = getRepositoryConnectionState(
      cloud,
      value,
      undefined,
      onboarding,
    ).connectorId;
    const queryKey = selectedRepositoryKey(cloud, value, selectedConnectorId);
    const previous = cache.getQueryState(queryKey);
    // Only seed from a completed, successful discovery read.
    // Preserve its age rather than extending authorization freshness.
    if (
      selected &&
      !repositoriesFetching &&
      !repositoriesError &&
      !previous?.isInvalidated &&
      (previous?.errorUpdatedAt ?? 0) <= repositoriesUpdatedAt
    ) {
      cache.setQueryData(queryKey, selected, {
        updatedAt: repositoriesUpdatedAt,
      });
    }
    setRepoId(value);
  };
  const showModelSettings =
    (!onboarding || guided) &&
    (canBrowseRepositories || (!!repoId && canQuery));
  const modelSettings = isCommitMonitoring ? (
    !existingConfiguration &&
    !deletedConfiguration && (
      <CommitScanAgentFields
        key={repoId}
        disabled={scanSettingsDisabled}
        inFooter
      />
    )
  ) : selectedDefinition && !workflowDefinition.isError ? (
    <ScanWorkflowModelPicker
      steps={selectedDefinition.steps}
      selections={workflowSelections}
      disabled={scanSettingsDisabled}
      onChange={updateWorkflowSelection}
    />
  ) : null;
  if (
    guided &&
    !canBrowseRepositories &&
    connectionStatus === "connect" &&
    !showConnectionRecovery
  ) {
    return (
      <ScanSetupPage onboarding="welcome" onboardingStep={1}>
        <FirstUseGitHubProvider
          description={
            <FormattedMessage
              id="security.firstScan.connectProviderHelp"
              defaultMessage="Authorize access in GitHub. You’ll choose a repository next."
              description="Explains what happens before picking a scan repository."
            />
          }
          connecting={connecting}
          onConnect={() => connect(connectorId)}
          onBack={() => onSkip?.()}
        />
      </ScanSetupPage>
    );
  }
  const renderEnvironmentField = (field: ReactNode) => {
    if (!guided) return field;
    const environmentName = environments?.find(
      (environment) => environment.id === environmentId,
    )?.label;
    const summary =
      environmentName ??
      intl.formatMessage(
        environmentsReady && environments?.length === 0
          ? {
              id: "security.firstScan.automaticEnvironment",
              defaultMessage: "Created when you start",
              description:
                "Default runtime environment is provisioned at scan start.",
            }
          : {
              id: "defenseFactory.plugin.chooseEnvironment",
              defaultMessage: "Choose an environment",
              description: "Choose a compatible Cloud environment.",
            },
      );
    return (
      <FirstUseEnvironmentDetails key={environmentKey} summary={summary}>
        {field}
      </FirstUseEnvironmentDetails>
    );
  };
  return (
    <ScanSetupPage
      busy={isBusy}
      onDiscard={clearDraft}
      editSchedule={!!editSchedule}
      onboarding={onboardingMode}
      onboardingStep={canQuery ? (repository ? 3 : 2) : 1}
      onSkip={
        onSkip
          ? () => {
              if (!guided) logOnboardingAction("skip");
              onSkip();
            }
          : undefined
      }
    >
      <ScanSetupForm
        modelSettings={showModelSettings && modelSettings}
        footer={
          canQuery ? (
            <Button
              color="primary"
              disabled={
                !repositoryReady ||
                connecting ||
                editing ||
                (!isScheduled && noScanCredits) ||
                (isScheduled && !cadenceReady) ||
                !environmentReady ||
                configSelectionUnavailable ||
                !canQuery ||
                (!isCommitMonitoring &&
                  (!workflowReady ||
                    !pathIsValid ||
                    serverInvalidScope ||
                    (!isScheduled && !!launchError))) ||
                (isCommitMonitoring &&
                  (configurationsPending ||
                    !!configurationError ||
                    !!existingConfiguration ||
                    !!deletedConfiguration ||
                    !!invalidNotificationRule ||
                    !isSpendingLimitValid(monitoringDraft.spendingLimitUsd) ||
                    monitoringQuotaExhausted ||
                    !cloud.identity))
              }
              loading={isSubmitting}
              onClick={() =>
                isCommitMonitoring
                  ? createMonitoring()
                  : isScheduled
                    ? createSchedule()
                    : launch()
              }
            >
              {isCommitMonitoring ? (
                <FormattedMessage
                  id="defenseFactory.scan.method.setUpMonitoring"
                  defaultMessage="Set up monitoring"
                  description="Primary action that creates continuous monitoring."
                />
              ) : editSchedule ? (
                <FormattedMessage
                  id="codexSecurity.scans.editSchedule.save"
                  defaultMessage="Save changes"
                  description="Save edits to the selected recurring scan configuration."
                />
              ) : isScheduled ? (
                <FormattedMessage
                  id="defenseFactory.scan.method.scheduleAction"
                  defaultMessage="Schedule Scan"
                  description="Primary action in New Scan that saves a recurring repository scan schedule. It does not start a scan immediately."
                />
              ) : (
                <FormattedMessage
                  id="codexSecurity.workbench.scans.launch.submit"
                  defaultMessage="Start Scan"
                  description="Primary action that starts one authorized full-repository Security scan."
                />
              )}
            </Button>
          ) : undefined
        }
      >
        {noScanCredits && !isScheduled && !isFundingError && (
          <ScanSetupAlertPortal>
            <ScanCreditNotice />
          </ScanSetupAlertPortal>
        )}
        {showConnectionRecovery ? (
          <ScanSetupAlert action={<GithubConnectionSettings />}>
            <FormattedMessage
              id="defenseFactory.plugin.connectGithubSettingsRecovery"
              defaultMessage="Couldn’t connect to GitHub. <retry>Try again</retry> or finish connecting in settings."
              description="Recovery options after the GitHub connection action fails during first-scan setup."
              values={{
                retry: (text) => (
                  <button
                    type="button"
                    className="font-medium underline underline-offset-2"
                    onClick={() => connect(connectingConnectorId)}
                  >
                    {text}
                  </button>
                ),
              }}
            />
          </ScanSetupAlert>
        ) : !canBrowseRepositories && connectionStatus === "connect" ? (
          <ScanSetupNotice
            action={
              <Button
                color="primary"
                onClick={() => connect(connectorId)}
                loading={connecting}
              >
                <FormattedMessage
                  id="defenseFactory.plugin.connectGithub"
                  defaultMessage="Connect GitHub"
                  description="Open GitHub connection setup."
                />
              </Button>
            }
          >
            <FormattedMessage
              id="defenseFactory.plugin.connectPrompt"
              defaultMessage="Connect GitHub to choose a repository and start a scan."
              description="A GitHub connection is required to launch a scan."
            />
          </ScanSetupNotice>
        ) : null}
        {connectionError && !showConnectionRecovery ? (
          <ScanSetupRetryNotice onRetry={() => connect(connectingConnectorId)}>
            <FormattedMessage
              id="defenseFactory.plugin.connectGithubError"
              defaultMessage="GitHub connection setup could not be completed. Try again."
              description="Sanitized error shown when GitHub connection setup fails."
            />
          </ScanSetupRetryNotice>
        ) : null}
        {reconnectConnectorIds.map((failedConnectorId) => {
          const connectionLabel =
            cloud.githubConnections?.find(
              (connection) => connection.connectorId === failedConnectorId,
            )?.label ?? "GitHub";
          return (
            <ScanSetupAlert
              key={failedConnectorId}
              action={
                <Button
                  color="primary"
                  loading={connecting}
                  disabled={connecting}
                  onClick={() => connect(failedConnectorId)}
                >
                  <FormattedMessage
                    id="defenseFactory.plugin.reconnectGithub"
                    defaultMessage="Reconnect {connection}"
                    description="Authorize the GitHub connection whose repository request failed."
                    values={{ connection: connectionLabel }}
                  />
                </Button>
              }
            >
              <p>
                <FormattedMessage
                  id="defenseFactory.plugin.githubAuthorizationRequired"
                  defaultMessage="Your {connection} connection needs authorization. Reconnect to load repositories and start a scan."
                  description="Shown when GitHub reports missing or invalid credentials during scan setup."
                  values={{ connection: connectionLabel }}
                />
              </p>
            </ScanSetupAlert>
          );
        })}
        {!canBrowseRepositories && connectionStatus === "disabled" ? (
          <ScanSetupAlert>
            <FormattedMessage
              id="defenseFactory.plugin.githubDisabled"
              defaultMessage="Your workspace administrator has disabled GitHub connections."
              description="GitHub cannot be connected under workspace policy."
            />
          </ScanSetupAlert>
        ) : null}
        {!canBrowseRepositories && connectionStatus === "loading" ? (
          <ScanSetupNotice loading />
        ) : null}
        {!canBrowseRepositories && connectionStatus === "error" ? (
          <ScanSetupRetryNotice
            onRetry={() =>
              void cache.invalidateQueries({ queryKey: ["bootstrap"] })
            }
          >
            <FormattedMessage
              id="defenseFactory.plugin.githubError"
              defaultMessage="GitHub connection availability could not be loaded."
              description="Sanitized error shown when GitHub connection state cannot be loaded."
            />
          </ScanSetupRetryNotice>
        ) : null}

        {canBrowseRepositories || (repoId && canQuery) ? (
          <>
            <div
              data-scan-repository=""
              className={
                useConfigs ? "df-scan-repository-section" : "df-scan-section"
              }
            >
              <RepositoryAccess
                stacked={guided || useConfigs}
                supplementaryControl={
                  // Gate the whole v2 control so clearing the repository also clears loading and retry.
                  // During onboarding, show it alongside the other scan parameters.
                  useConfigs && repoId && showScanParameters ? (
                    <>
                      {configCatalog.isPending ? (
                        <span
                          role="status"
                          className="flex items-center gap-2 text-[12px] leading-[18px] text-token-text-secondary"
                        >
                          <LoadingIndicator />
                          <FormattedMessage
                            id="defenseFactory.plugin.checkingForMatchingEnvironments"
                            defaultMessage="Checking for matching environments…"
                            description="Environment config catalog loading status."
                          />
                        </span>
                      ) : null}
                      {configCatalog.isError ? (
                        <ScanSetupRetryNotice
                          onRetry={() => configCatalog.refetch()}
                        >
                          <FormattedMessage
                            id="defenseFactory.plugin.configsUnavailable"
                            defaultMessage="Environments could not be loaded. Try again."
                            description="Environment config catalog error."
                          />
                        </ScanSetupRetryNotice>
                      ) : null}
                      {/* The catalog query follows the selected repository. Only a successful lookup
                          can tell the picker that this repository has no matching environments. */}
                      {configCatalog.isSuccess ? (
                        <ScanEnvironmentConfigField
                          key={environmentKey}
                          catalog={configCatalog.data}
                          generationEnabled={
                            cloud.environmentGenerationEnabled === true &&
                            (connectorId == null ||
                              connectorId === PUBLIC_GITHUB_CONNECTOR_ID)
                          }
                          selection={configSelection}
                          onChange={(selection) =>
                            setConfigChoice({ key: environmentKey, selection })
                          }
                          disabled={isBusy || configCatalog.isFetching}
                        />
                      ) : null}
                    </>
                  ) : undefined
                }
                label={
                  <FormattedMessage
                    id="defenseFactory.plugin.repository"
                    defaultMessage="Repository"
                    description="Source repository for a Security scan."
                  />
                }
                enabled={
                  canBrowseRepositories && (!guided || showGuidedAccessHelp)
                }
                connectorIds={connectorIds}
                fetching={repositoryPickerFetching}
              >
                {guided ? (
                  <>
                    <WorkbenchSearchInput
                      id={radioGroupId + "-search"}
                      inputRef={repositorySearch}
                      label={intl.formatMessage({
                        id: "defenseFactory.plugin.searchRepos",
                        defaultMessage: "Search repositories",
                        description: "Search accessible GitHub repositories.",
                      })}
                      placeholder={intl.formatMessage({
                        id: "security.firstScan.findRepository",
                        defaultMessage: "Find a repository",
                        description: "Choose a repository to scan.",
                      })}
                      searchQuery={text}
                      onSearchQueryChange={setText}
                    />
                    {guidedRepositoryOptions.length > 0 ? (
                      <fieldset
                        className="df-first-scan-repositories"
                        disabled={isBusy}
                      >
                        <legend className="sr-only">
                          <FormattedMessage
                            id="defenseFactory.plugin.chooseRepo"
                            defaultMessage="Choose a repository"
                            description="Choose a repository to scan."
                          />
                        </legend>
                        {guidedRepositoryOptions.map((option) => (
                          <label key={option.value}>
                            <input
                              type="radio"
                              name={radioGroupId}
                              checked={repoId === option.value}
                              onChange={() => chooseRepository(option.value)}
                            />
                            <WorkbenchIcon name="folder" />
                            <span>
                              {option.label}
                              {option.description && (
                                <small className="block text-secondary">
                                  {option.description}
                                </small>
                              )}
                            </span>
                          </label>
                        ))}
                      </fieldset>
                    ) : repositoriesPending ||
                      repositoriesFetching ||
                      !searchIsCurrent ? (
                      <WorkbenchState loading variant="inline" />
                    ) : (
                      !repositoriesFailed && !hasMoreRepositories && (
                        <p role="status" className="df-first-use-empty-repositories">
                          <FormattedMessage
                            id="defenseFactory.plugin.searchReposEmpty"
                            defaultMessage="No matching repositories"
                            description="Empty state for the repository picker."
                          />
                        </p>
                      )
                    )}
                    {selectionOutsideSearch && (
                      <div className="df-first-use-retained-repository">
                        <span role="status">
                          <FormattedMessage
                            id="security.firstScan.retainedRepository"
                            defaultMessage="Selected repository: {name}"
                            description="Shows a selected scan target that does not match the current search."
                            values={{
                              name: (
                                <strong>
                                  {repository.repository_full_name}
                                </strong>
                              ),
                            }}
                          />
                        </span>
                        <Button
                          color="ghostSecondary"
                          size="compact"
                          disabled={isBusy}
                          onClick={() => {
                            setRepoId("");
                            repositorySearch.current?.focus({
                              preventScroll: true,
                            });
                          }}
                        >
                          <FormattedMessage
                            id="security.firstScan.clearRepository"
                            defaultMessage="Clear selection"
                            description="Clear a scan target outside the repository search results."
                          />
                        </Button>
                      </div>
                    )}
                    {hasMoreRepositories && (
                      <Button
                        color="ghostSecondary"
                        disabled={isBusy || repositoriesFetching}
                        onClick={() =>
                          void fetchNextPage({ cancelRefetch: false })
                        }
                      >
                        <FormattedMessage
                          id="security.firstScan.moreRepos"
                          defaultMessage="Show more repositories"
                          description="Load another page of available scan targets."
                        />
                      </Button>
                    )}
                    {showGuidedAccessHelp && (
                      <RepositoryAccessFooter
                        disabled={repositoryPickerFetching}
                        connectorIds={connectorIds}
                        onOpen={repositoryAccessRefresh.onOpen}
                      />
                    )}
                  </>
                ) : (
                  <Select
                    value={repoId}
                    block
                    disabled={isBusy || !!editSchedule}
                    pill={false}
                    searchable
                    clearable
                    triggerClassName={`df-repository-picker ${workbenchStyles.selectControl}`}
                    size={useConfigs ? "xl" : undefined}
                    optionIndicatorPosition="end"
                    OptionView={RepositoryPickerValue}
                    TriggerStartIcon={RepositoryPickerIcon}
                    footer={
                      useConfigs ? (
                        <RepositoryAccessFooter
                          disabled={repositoryPickerFetching}
                          connectorIds={connectorIds}
                          onOpen={repositoryAccessRefresh.onOpen}
                        />
                      ) : undefined
                    }
                    TriggerView={RepositoryPickerValue}
                    searchValue={text}
                    onSearchChange={setText}
                    onOpenChange={setRepositoryPickerOpen}
                    searchPlaceholder={intl.formatMessage({
                      id: "defenseFactory.plugin.searchRepos",
                      defaultMessage: "Search repositories",
                      description: "Search accessible GitHub repositories.",
                    })}
                    searchPredicate={(option) =>
                      searchIsCurrent && Number.isFinite(option.rank)
                    }
                    searchEmptyMessage={
                      repositoriesError ? (
                        <FormattedMessage
                          id="defenseFactory.request.error.repositorySearch"
                          defaultMessage="Search is unavailable"
                          description="Repository picker state after a search request fails, instead of incorrectly reporting no matches. A retry action is shown beside the picker."
                        />
                      ) : repositoriesPending ||
                        !searchIsCurrent ||
                        hasNextPage ? (
                        <FormattedMessage
                          id="defenseFactory.plugin.searchReposLoading"
                          defaultMessage="Searching repositories…"
                          description="Status while repository search results load."
                        />
                      ) : (
                        <FormattedMessage
                          id="defenseFactory.plugin.searchReposEmpty"
                          defaultMessage="No matching repositories"
                          description="Empty state for the repository picker."
                        />
                      )
                    }
                    // Select's loading prop disables typing, including during remote searches.
                    endAdornment={
                      repositoryPickerFetching ? (
                        <LoadingIndicator className="h-4 w-4" />
                      ) : (
                        <WorkbenchIcon name="chevronDown" />
                      )
                    }
                    pagination={{
                      hasNextPage: hasMoreRepositories,
                      isFetching: repositoriesFetching,
                      onLoadMore: () => {
                        void fetchNextPage({ cancelRefetch: false });
                      },
                    }}
                    options={repositoryOptions}
                    aria-label={intl.formatMessage({
                      id: "defenseFactory.plugin.chooseRepo",
                      defaultMessage: "Choose a repository",
                      description: "Choose a repository to scan.",
                    })}
                    onChange={(option) => chooseRepository(option.value)}
                    placeholder={intl.formatMessage({
                      id: useConfigs
                        ? "defenseFactory.plugin.searchRepositoryPlaceholder"
                        : "defenseFactory.plugin.chooseRepo",
                      defaultMessage: useConfigs
                        ? "Search for a repository"
                        : "Choose a repository",
                      description: "Choose a repository to scan.",
                    })}
                  />
                )}
              </RepositoryAccess>
              {repositoryRetryError ? (
                <ScanSetupRetryNotice
                  retrying={repositoriesFetching}
                  onRetry={() =>
                    Promise.all([
                      repositoriesError
                        ? repositoriesNextPageError
                          ? fetchNextPage({ cancelRefetch: false })
                          : refreshRepositories()
                        : undefined,
                      selectedRepositoryError
                        ? refreshSelectedRepository()
                        : undefined,
                    ])
                  }
                >
                  <FormattedMessage
                    id="codexSecurity.workbench.scans.launch.repositoriesUnavailable"
                    defaultMessage="Some repositories could not be loaded. Try again."
                    description="Sanitized inline error for repository availability on the New Scan form."
                  />
                </ScanSetupRetryNotice>
              ) : null}

              {onboarding && !guided && showScanParameters && pathFields}
              {!useConfigs && showScanParameters ? renderEnvironmentField(
                <ScanSetupFieldRow
                  label={
                    <FormattedMessage
                      id="defenseFactory.plugin.cloudEnvironment"
                      defaultMessage="Environment"
                      description="Cloud runtime environment for a scan."
                    />
                  }
                  value={
                    repoId ? (
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="min-w-0 flex-1">
                          {!editSchedule &&
                          environments?.length === 0 &&
                          !environmentsPending ? (
                            <div className="flex flex-col gap-0.5">
                              <span>
                                {createdEnvironmentId ? (
                                  <FormattedMessage
                                    id="defenseFactory.plugin.scanEnvironmentCreated"
                                    defaultMessage="Environment ready"
                                    description="The scan's environment was created successfully and will be reused on retry."
                                  />
                                ) : (
                                  <FormattedMessage
                                    id="defenseFactory.plugin.scanEnvironmentAutomatic"
                                    defaultMessage="Auto"
                                    description="A Cloud environment will be created automatically with default settings when the scan starts."
                                  />
                                )}
                              </span>
                              {!createdEnvironmentId ? (
                                <span className="text-token-text-secondary text-[12px] leading-4">
                                  <FormattedMessage
                                    id="defenseFactory.plugin.scanEnvironmentAutomaticDescription"
                                    defaultMessage="Created when you start"
                                    description="Explains that the environment uses default settings and is created only when the user starts the scan or monitoring."
                                  />
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <Select
                              value={environmentId ?? ""}
                              disabled={isBusy}
                              block
                              pill={false}
                              triggerClassName={workbenchStyles.selectControl}
                              options={
                                environments?.map((environment) => ({
                                  value: environment.id,
                                  label: environment.label,
                                })) ?? []
                              }
                              loading={
                                environmentsPending || environmentsFetching
                              }
                              aria-label={intl.formatMessage({
                                id: "defenseFactory.plugin.chooseEnvironment",
                                defaultMessage: "Choose an environment",
                                description:
                                  "Choose a compatible Cloud environment.",
                              })}
                              onChange={(option) =>
                                setSelectedEnvironment({
                                  key: environmentKey,
                                  id: option.value,
                                })
                              }
                              placeholder={intl.formatMessage({
                                id: "defenseFactory.plugin.chooseEnvironment",
                                defaultMessage: "Choose an environment",
                                description:
                                  "Choose a compatible Cloud environment.",
                              })}
                            />
                          )}
                        </div>
                        {canEditEnvironment ? (
                          <Tooltip content={editEnvironmentLabel}>
                            <Button
                              color="ghostSecondary"
                              size="iconCircle"
                              onClick={() => editEnvironment(environmentId)}
                              disabled={isBusy}
                              aria-label={editEnvironmentLabel}
                            >
                              <Pencil className="h-4 w-4" aria-hidden />
                            </Button>
                          </Tooltip>
                        ) : null}
                        <Tooltip
                          content={
                            environmentId
                              ? createEnvironmentLabel
                              : customizeEnvironmentLabel
                          }
                        >
                          <Button
                            color="ghostSecondary"
                            size="iconCircle"
                            onClick={() => editEnvironment(undefined)}
                            disabled={
                              !repository || !environmentsReady || isBusy
                            }
                            loading={editing}
                            aria-label={
                              environmentId
                                ? createEnvironmentLabel
                                : customizeEnvironmentLabel
                            }
                          >
                            {environmentId ? (
                              <Plus className="h-4 w-4" aria-hidden />
                            ) : (
                              <Pencil className="h-4 w-4" aria-hidden />
                            )}
                          </Button>
                        </Tooltip>
                      </div>
                    ) : (
                      <span className="text-[14px] leading-5 text-token-text-secondary">
                        <FormattedMessage
                          id="defenseFactory.plugin.chooseRepoFirst"
                          defaultMessage="Choose a repository first"
                          description="A repository must be selected before showing compatible environments."
                        />
                      </span>
                    )
                  }
                />
              ) : null}
              {editSchedule && environmentsReady && !environmentId ? (
                <ScanSetupAlert>
                  <FormattedMessage
                    id="codexSecurity.scans.editSchedule.missingEnvironment"
                    defaultMessage="The saved environment is unavailable. Choose another environment to save your changes."
                    description="The user must explicitly select a compatible environment before editing this scheduled scan."
                  />
                </ScanSetupAlert>
              ) : null}
              {environmentError ? (
                <ScanSetupRetryNotice onRetry={() => refreshEnvironments()}>
                  <FormattedMessage
                    id="codexSecurity.workbench.scans.launch.environmentsUnavailable"
                    defaultMessage="Compatible Cloud environments could not be loaded. Try again or choose another repository."
                    description="Sanitized inline error for Cloud environment availability on the New Scan form."
                  />
                </ScanSetupRetryNotice>
              ) : null}
              {configurationError ? (
                <ScanSetupRetryNotice onRetry={() => refreshConfiguration()}>
                  {isCommitMonitoring ? (
                    <FormattedMessage
                      id="codexSecurity.workbench.scans.launch.monitoringAvailabilityUnavailable"
                      defaultMessage="Continuous monitoring settings could not be checked. Try again before setting up continuous monitoring."
                      description="Sanitized blocking error when duplicate monitoring cannot be checked."
                    />
                  ) : (
                    <FormattedMessage
                      id="codexSecurity.workbench.scans.launch.environmentPreferenceUnavailable"
                      defaultMessage="The saved environment preference could not be loaded. You can still use the available environment settings or try again."
                      description="Sanitized non-blocking error for the suggested scan environment."
                    />
                  )}
                </ScanSetupRetryNotice>
              ) : null}
              {editorError ? (
                <ScanSetupAlert>
                  <FormattedMessage
                    id="codexSecurity.workbench.scans.launch.environmentEditorUnavailable"
                    defaultMessage="Cloud environment setup could not be completed. Try the environment action again."
                    description="Sanitized inline error shown when creating or editing a Cloud environment fails."
                  />
                </ScanSetupAlert>
              ) : null}
            </div>

            <div
              className={
                showScanParameters && !guided ? "df-scan-section" : undefined
              }
              hidden={!showScanParameters && !guided}
            >
              {!onboarding && (
                <ScanMethodFields
                  method={isScheduled ? "scheduled" : scope}
                  monitoringSettings={
                    isCommitMonitoring &&
                    repository &&
                    !existingConfiguration &&
                    !deletedConfiguration && (
                      <ContinuousScanAdvanced
                        branch={repository.default_branch}
                        value={monitoringDraft}
                        onChange={(updates) =>
                          setMonitoringDraft((draft) => ({
                            ...draft,
                            ...updates,
                          }))
                        }
                        disabled={isBusy}
                        allowEarliest={allowEarliest}
                        notificationError={
                          invalidNotificationRule ? (
                            <FormattedMessage
                              id="defenseFactory.plugin.monitoringNotificationsIncomplete"
                              defaultMessage="Give each notification rule a name and add a validated Slack channel before continuing."
                              description="Explains why continuous scan setup is unavailable while a notification rule is incomplete."
                            />
                          ) : null
                        }
                      />
                    )
                  }
                  schedulingEnabled={scheduleScope.enabled}
                  disabled={scanSettingsDisabled || !!editSchedule}
                  onChange={(value) => {
                    setScope(value === "scheduled" ? "full-commit" : value);
                    setScheduled(value === "scheduled");
                    resetSchedule();
                  }}
                />
              )}

              {schedulingAvailable && (
                <div hidden={!isScheduled}>
                  <ScanScheduleFields
                    cron={cron}
                    onCronChange={setCron}
                    timezone={timezone}
                    onTimezoneChange={setTimezone}
                    disabled={scanSettingsDisabled}
                  />
                  {invalidSchedule && (
                    <ScanSetupRetryNotice
                      inline
                      onRetry={() => createSchedule()}
                      retrying={creatingSchedule}
                    >
                      <FormattedMessage
                        id="codexSecurity.workbench.scans.schedule.invalid.error"
                        defaultMessage="Check the five-field cron expression and IANA time zone, then try again."
                        description="Inline New Scan validation error when the schedule API rejects the entered cadence. The form retains the user's values."
                      />
                    </ScanSetupRetryNotice>
                  )}
                </div>
              )}

              {(!onboarding || guided) && pathFields}
              {guided && workflowDefinition.isSuccess && !showPathScope && (
                <ScanSetupFieldRow
                  label={
                    <FormattedMessage
                      id="defenseFactory.scan.scope.dialogLabel"
                      defaultMessage="Scope"
                      description="Label for choosing the repository paths covered by the scan."
                    />
                  }
                  value={
                    <span className="df-first-use-fixed-scope">
                      <FormattedMessage
                        id="defenseFactory.scan.scope.repository"
                        defaultMessage="Full repository"
                        description="Scan the entire selected repository."
                      />
                    </span>
                  }
                />
              )}

              {!isCommitMonitoring && workflowDefinition.isError ? (
                <ScanAgentOptionsError
                  onRetry={() => workflowDefinition.refetch()}
                />
              ) : !isCommitMonitoring &&
                !workflowDefinition.data ? null : onboarding && !guided ? (
                selectedDefinition?.steps.map((step) => (
                  <ScanWorkflowFields
                    key={step.id}
                    step={step}
                    selection={workflowSelections[step.id]}
                    disabled={isBusy}
                    onChange={(field, value) =>
                      updateWorkflowSelection(step.id, field, value)
                    }
                  />
                ))
              ) : null}
            </div>

            {isCommitMonitoring && deletedConfiguration ? (
              <ScanSetupNotice
                action={
                  canRestoreConfiguration ? (
                    <Button
                      color="outlineSurface"
                      loading={restoringMonitoring}
                      disabled={isBusy}
                      onClick={() => restoreMonitoring()}
                    >
                      <FormattedMessage
                        id="defenseFactory.plugin.scanSetup.restore"
                        defaultMessage="Restore configuration"
                        description="Explicitly restore the repository's deleted continuous scan configuration."
                      />
                    </Button>
                  ) : undefined
                }
              >
                {canRestoreConfiguration ? (
                  <FormattedMessage
                    id="defenseFactory.plugin.scanSetup.deleted"
                    defaultMessage="This repository has a deleted continuous monitoring configuration. Restore it to keep its settings and history. Scanning resumes automatically if it was enabled before deletion."
                    description="Explains the recovery path instead of submitting a conflicting create request."
                  />
                ) : (
                  <FormattedMessage
                    id="defenseFactory.plugin.scanSetup.deletedReadOnly"
                    defaultMessage="This repository has a deleted continuous monitoring configuration. Ask its owner or a workspace admin to restore it."
                    description="Recovery guidance when the current user cannot restore a deleted configuration."
                  />
                )}
              </ScanSetupNotice>
            ) : null}
            {isCommitMonitoring && restoreError ? (
              <ScanSetupRetryNotice onRetry={() => restoreMonitoring()}>
                <FormattedMessage
                  id="defenseFactory.request.error.restore"
                  defaultMessage="The configuration couldn’t be restored. Try Restore again."
                  description="Failure anchored to the Restore button for the configuration that could not be restored."
                />
              </ScanSetupRetryNotice>
            ) : null}
            {isCommitMonitoring && existingConfiguration ? (
              <ScanSetupNotice
                action={
                  <WorkbenchLink
                    color="outlineSurface"
                    to={`/repositories/${encodeURIComponent(repoId)}`}
                  >
                    <FormattedMessage
                      id="codexSecurity.createPanel.viewExistingScan"
                      defaultMessage="View continuous monitoring"
                      description="Open this repository's existing continuous monitoring configuration."
                    />
                  </WorkbenchLink>
                }
              >
                <FormattedMessage
                  id="codexSecurity.createPanel.alreadyScannedMessage"
                  defaultMessage="Continuous monitoring is already configured for this repository."
                  description="Inline notice that prevents creating duplicate repository monitoring."
                />
              </ScanSetupNotice>
            ) : null}
            {isCommitMonitoring &&
            !configurationsPending &&
            !configurationError &&
            monitoringQuotaExhausted ? (
              <ScanSetupAlert>
                <FormattedMessage
                  id="defenseFactory.plugin.monitoringQuota"
                  defaultMessage="This workspace has reached its limit of {count, number} repositories with continuous monitoring configured."
                  description="The workspace cannot create more repository monitoring configurations."
                  values={{ count: monitoringLimit }}
                />
              </ScanSetupAlert>
            ) : null}

            {isScheduled &&
            scheduleError &&
            !serverInvalidScope &&
            !invalidSchedule ? (
              <ScanSetupRetryNotice
                onRetry={() => createSchedule()}
                retrying={creatingSchedule}
              >
                {editSchedule ? (
                  <FormattedMessage
                    id="codexSecurity.scans.editSchedule.saveError"
                    defaultMessage="Couldn’t confirm the changes. Check Recurring scans before trying again."
                    description="An edit could not be confirmed. The server may have received the update."
                  />
                ) : (
                  <FormattedMessage
                    id="codexSecurity.workbench.scans.schedule.create.error"
                    defaultMessage="Schedule creation could not be confirmed. Retry with the same settings to avoid creating a duplicate."
                    description="Inline New Scan error after a schedule creation request fails or loses its response. Retrying unchanged settings reuses the idempotency key."
                  />
                )}
              </ScanSetupRetryNotice>
            ) : null}
            {!isCommitMonitoring &&
            !isScheduled &&
            launchError &&
            !(
              launchError instanceof DefenseFactoryRequestError &&
              launchError.scanLaunchFailure === "invalid_scope"
            ) ? (
              isFundingError ? (
                <ScanFundingError
                  onRetry={() => launch()}
                  retrying={launching || !workflowReady}
                >
                  <ScanLaunchErrorMessage
                    error={launchError}
                    canEditEnvironment={canEditEnvironment}
                  />
                </ScanFundingError>
              ) : (
                <ScanLaunchErrorNotice
                  error={launchError}
                  canEditEnvironment={canEditEnvironment}
                  onRetry={() => launch()}
                  retrying={launching || !workflowReady}
                />
              )
            ) : null}
            {isCommitMonitoring && monitoringCreateError ? (
              <ScanSetupRetryNotice onRetry={() => createMonitoring()}>
                <FormattedMessage
                  id="codexSecurity.workbench.scans.launch.monitoringCreateUnavailable"
                  defaultMessage="Continuous monitoring could not be set up. Try again."
                  description="Sanitized inline error after creating continuous monitoring fails."
                />
              </ScanSetupRetryNotice>
            ) : null}
          </>
        ) : null}
      </ScanSetupForm>
    </ScanSetupPage>
  );
}
