import type { components as AardvarkComponents } from "@oai/aardvark-client/components";
import type { paths as AardvarkPaths } from "@oai/aardvark-client/paths";
import type {
  paths as CodexPaths,
  components as CodexComponents,
} from "@oai/codex-backend-client";
import type { DefenseFactoryImportTransferMetadata } from "@oai/first-party-plugin-bridge/defense-factory";
import type {
  DefenseFactoryBridge,
  DefenseFactoryImportContext,
} from "./native-imports";

import type { paths as RedPaths } from "./red-assessment-contract";

export type OnboardingState =
  | { status: "unseen"; hasScans?: boolean | null }
  | { status: "dismissed" | "completed" };

export type DefenseFactoryBootstrap = {
  preview?: { revision: string; dataEnvironment: "staging" } | null;
  onboarding?: OnboardingState | null;
  access: "denied" | "allowed";
  assessmentsEnabled?: boolean;
  validationPreviewEnabled?: boolean;
  phpSecurityAdvisoryEnabled?: boolean;
  accountId: string;
  // Display name from the host's selected account; never used for authorization.
  workspaceName?: string | null;
  // The host's selected workspace role is used only for settings guidance.
  isWorkspaceAdmin?: boolean | null;
  locale: string;
  initialPath: string;
  /** Optional host-owned URL for native new-tab and copy-link actions. */
  hostAppUrl?: string;
  webOrigin: string;
  /** Public CLI ingress, which can differ from the browser origin on devboxes. */
  importApiBaseUrl?: string | null;
  /** Null means setup could not be checked; the receiving APIs still authorize reads. */
  githubConnected?: boolean | null;
  githubConnectorIds?: string[] | null;
  /** Available when Sheep can resolve connection-specific GitHub setup links. */
  githubAccessEnabled?: boolean;
  /** Missing on older Sheep deployments; bulk Security Review stays hidden. */
  securityReviewBatchEnabled?: boolean;
  securityReviewDisableEnabled?: boolean;
  identity?: {
    accountId: string;
    workspaceId: string | null;
    userId: string;
    /** Display-only name of the authenticated creator; absent on older backends. */
    userName?: string | null;
    isAdmin: boolean;
    workflowsEnabled: boolean;
  };
  isEligibleWorkspace?: boolean;
  requiresCodexCloud?: boolean;
  // Security access is missing in an otherwise eligible workspace.
  requiresSecurityAccess?: boolean;
  overviewEnabled?: boolean;
  /** UI rollout and product access; missing means no query or chart. */
  showFixedFindingsInOverview?: boolean;
  /** UI rollout and product access; missing means no query or timeline. */
  showFindingActivityTimeline?: boolean;
  usageHistoryEnabled?: boolean;
  /** Missing on older Sheep deployments; Prioritization stays hidden by default. */
  prioritizationEnabled?: boolean;
  canonicalFindingsEnabled?: boolean;
  findingChatEnabled?: boolean;
  /** Older hosts omit the processing-status endpoint. */
  scanStatusEnabled?: boolean;
  /** Separate visual rollout; older hosts keep the existing finding detail UI. */
  findingDetailDesignEnabled?: boolean;
  /** Missing on older Sheep deployments; Suggested fix stays hidden by default. */
  remediationEnabled?: boolean;
  /** The Fixes API and widget both support filtering and counting before pagination. */
  fixesServerPaginationEnabled?: boolean;
  /** Whether Re-generate can replace the current fix with a fresh run. */
  fixRecoveryEnabled?: boolean;
  /** Missing on Sheep versions without the canonical assignment tools. */
  canonicalDuplicateUndoAvailable?: boolean;
  canonicalAssignmentAvailable?: boolean;
  /** Older Sheep versions retain manual owner entry without directory search. */
  canonicalAssigneeSearchAvailable?: boolean;
  canonicalTriageAvailable?: boolean;
  /** Missing on older backends; Cloud fixes also require a supporting host. */
  fixWithCodexCloudEnabled?: boolean;
  /** Versioned backend launch tool; older Sheep deployments use the legacy action. */
  fixWithCodexCloudBackendVersion?: number;
  workspaceNotificationsEnabled?: boolean;
  commitScanModelSelectionEnabled?: boolean;
  // Missing on older Sheep deployments; scheduling stays hidden until explicitly enabled.
  workflowSchedulingEnabled?: boolean;
  /** ASB repository-scan rollout; missing on older Sheep deployments means off. */
  scanEnvironmentSelectionEnabled?: boolean;
  /** Independent generation gate; older Sheep versions omit it. Treat missing as off. */
  environmentGenerationEnabled?: boolean;
  /** Sheep advertises the small dashboard response when its tool is available. */
  dashboardFindingsSummaryEnabled?: boolean;
  /** Shared coverage UI gate; missing on older Sheep deployments means off. */
  repositoryCoverageEnabled?: boolean;
  /** Present only when the signed actor can read the private inbox. */
  privateImportedFindingsEnabled?: boolean;
  /** Signed assessment controls remain unavailable unless Sheep advertises them. */
  privateFindingTargetEditsEnabled?: boolean;
  privateFindingAssessmentsEnabled?: boolean;
  privateFindingPublicationEnabled?: boolean;
  /** Older Sheep versions omit the repository policy and run-history tools. */
  securityReviewEnabled?: boolean;
  // Older Sheep versions hard-coded securityReviewEnabled; require explicit rollout support.
  securityReviewRolloutEnabled?: boolean;
  /** Older backends omit this until external finding reads are available. */
  externalFindingsEnabled?: boolean;
  /** Uploads can be paused while saved external findings remain readable. */
  canImportFindings?: boolean;
  // Billing notices are shown only when the account's billing mode is charge.
  billingEnabled?: boolean;
  // Product eligibility resolved by Aardvark and forwarded by Sheep bootstrap.
  billingAccess?: "supported" | "legacy_grace" | "unsupported";
  // Grace deadline for existing accounts without the entitlement, including expired grace.
  legacyPlanGraceEndsAt?: string | null;
  scanLimits?: {
    count: number;
    lookbackDays: number;
    lookbackDaysOptions?: number[];
  };
  notifications?: {
    maxRules: number;
    maxDestinations: number;
    canConfigure: boolean;
  };
  github?: {
    status: "loading" | "error" | "connected" | "connect" | "disabled";
    connectorId: string;
    reconnect: boolean;
  };
  githubConnections?: Array<DefenseFactoryGithubConnection>;
};

export type DefenseFactoryGithubConnection = NonNullable<
  DefenseFactoryBootstrap["github"]
> & {
  label: string;
  isPublic: boolean;
};

/** Sheep owns access and domain configuration; the host supplies setup presentation. */
export type DefenseFactoryBackendBootstrap = Omit<
  DefenseFactoryBootstrap,
  | "locale"
  | "initialPath"
  | "github"
  | "githubConnections"
  | "workspaceName"
  | "isWorkspaceAdmin"
>;

/** Choosers need repository membership, not environment settings or secrets. */
type CloudEnvironmentSummary = Pick<
  JsonResponse<CodexPaths["/api/codex/environments"]["get"]>[number],
  "id" | "label" | "repos" | "github_connector_id"
> & {
  repo_map?: Record<string, null> | null;
  permissions?: Pick<
    CodexComponents["schemas"]["Permissions"],
    "can_write"
  > | null;
};

/** Sheep checks this workspace against the signed request before forwarding the write. */
type WithChatWorkspace<Operation> = Operation & {
  requestBody: {
    content: { "application/json": { chat_workspace_id?: string } };
  };
};

type WithJsonResponse<Operation, Data> = Omit<Operation, "responses"> & {
  responses: { 200: { content: { "application/json": Data } } };
};

/** Sheep always includes the current phase and omits unavailable timestamps. */
type ScanProgressResponse = AardvarkComponents["schemas"]["ScanPhaseProgress"];
export type ScanProgress = {
  phase: NonNullable<ScanProgressResponse["phase"]> | null;
  processing_finished_at?: NonNullable<ScanProgressResponse["processing_finished_at"]>;
};

/** The host allowlist owns the event payloads accepted from the plugin. */
export type DefenseFactoryProductEvent = Parameters<
  DefenseFactoryBridge["logSecurityEvent"]
>[0];

/** Sheep keeps old callers on v1; this UI explicitly selects the v2 reader contract. */
type WithFindingsV2<T extends { parameters: object }, Extra = unknown> = Omit<
  T,
  "parameters"
> & {
  parameters: Omit<T["parameters"], "query"> & {
    query: { api_version: "v2" } & Extra &
      (T["parameters"] extends {
        query?: infer Query;
      }
        ? Query
        : Record<never, never>);
  };
};

/** Sheep's GitHub reader adds these without changing the saved report. */
export type RepositorySourceExcerpt = {
  path: string;
  start_line: number;
  end_line: number;
  revision: string;
  code: string;
  truncated: boolean;
};

/** Sheep projects the API result onto the fields this app needs. */
type SecurityReviewBatchResult = Pick<
  CodexComponents["schemas"]["RepositoryReviewResult"],
  "repository" | "status" | "changed"
> & {
  setting?: {
    repository: string;
    security_review?: Pick<
      CodexComponents["schemas"]["RepositorySecurityReviewSetting"],
      "review_preference" | "workspace_review_preference"
    > | null;
  } | null;
};

/** Session tools accept IDs only; policy changes are fixed by the receiving API. */
type SecurityReviewBatchOperation = {
  requestBody: {
    content: {
      "application/json": CodexComponents["schemas"]["RepositoryReviewQuery"];
    };
  };
  responses: {
    200: {
      content: {
        "application/json": { results: SecurityReviewBatchResult[] };
      };
    };
  };
};

type RemediationPatch = AardvarkComponents["schemas"]["RemediationPatch"];

export type FindingFixCard = {
  version: string;
  canonical_finding_id: string;
  enabled?: boolean;
  title: string | null;
  generation_completed?: boolean | null;
  can_regenerate_after_unconfirmed_request?: boolean | null;
  latest_patch:
    | (Pick<
        RemediationPatch,
        | "id"
        | "status"
        | "generation_status"
        | "outcome"
        | "pull_request_status"
        | "pull_request_url"
      > & {
        revision_number?: number | null;
        has_pull_request: boolean;
        latest_verification: Pick<
          NonNullable<RemediationPatch["latest_verification"]>,
          "status"
        > | null;
        summary: string | null;
        static_check_summary?: {
          total: number;
          passed: number;
          failed: number;
          inconclusive: number;
        } | null;
        has_changes: boolean;
        file_count: number | null;
      })
    | null;
};

/** Operations exposed only to the first-party Codex Security Cloud plugin resource. */
export type DefenseFactoryApi = {
  finding_import_jobs_get: AardvarkPaths["/internal/aardvark/finding-transfers/v3/finding_import_jobs/{import_id}"]["get"];
  finding_import_jobs_create: AardvarkPaths["/internal/aardvark/finding-transfers/v3/finding_import_jobs"]["post"];
  security_review_repositories: WithJsonResponse<
    Omit<CodexPaths["/api/codex/settings/code_review"]["get"], "parameters"> & {
      parameters: {
        query?: Pick<
          NonNullable<
            CodexPaths["/api/codex/settings/code_review"]["get"]["parameters"]["query"]
          >,
          "connector_id" | "next_token" | "per_page"
        >;
      };
    },
    {
      repo_review_settings: Array<{
        repository: JsonResponse<
          CodexPaths["/api/codex/settings/code_review"]["get"]
        >["repo_review_settings"][number]["repository"];
        security_review: DefenseFactoryResponse<"security_review_get">["security_review"];
      }>;
      next_token: string | null;
    }
  >;
  finding_import_context_get: AardvarkPaths["/internal/aardvark/finding-transfers/finding_import_context"]["get"];
  imported_findings_assessments_create: AardvarkPaths["/internal/aardvark/finding-transfers/imported_findings/{imported_finding_id}/assessments"]["post"];
  imported_findings_assessments_get: AardvarkPaths["/internal/aardvark/finding-transfers/imported_findings/{imported_finding_id}/assessments/{assessment_id}"]["get"];
  imported_findings_assessments_publish: AardvarkPaths["/internal/aardvark/finding-transfers/imported_findings/{imported_finding_id}/assessments/{assessment_id}/publication"]["post"];
  imported_findings_list: AardvarkPaths["/internal/aardvark/finding-transfers/v3/imported_findings"]["get"];
  imported_findings_targets_replace: AardvarkPaths["/internal/aardvark/finding-transfers/imported_findings/{imported_finding_id}/targets"]["post"];
  imported_findings_get: AardvarkPaths["/internal/aardvark/finding-transfers/v3/imported_findings/{imported_finding_id}"]["get"];
  imported_observations_list: AardvarkPaths["/internal/aardvark/finding-transfers/imported_findings/{imported_finding_id}/observations"]["get"];
  imported_observations_get: AardvarkPaths["/internal/aardvark/finding-transfers/imported_findings/{imported_finding_id}/observations/{observation_id}"]["get"];
  security_review_query: SecurityReviewBatchOperation;
  security_review_enable: SecurityReviewBatchOperation;
  security_review_disable: SecurityReviewBatchOperation;
  security_review_get: WithJsonResponse<
    CodexPaths["/api/codex/settings/code_review/{repo_id}"]["get"],
    {
      security_review: Pick<
        NonNullable<
          JsonResponse<
            CodexPaths["/api/codex/settings/code_review/{repo_id}"]["get"]
          >["security_review"]
        >,
        "global_review_preference" | "review_preference"
      > | null;
    }
  >;
  security_review_runs: AardvarkPaths["/api/aardvark/security-reviews/runs"]["get"];

  assessments_list: RedPaths["/assessments"]["get"];
  onboarding_discovery: AardvarkPaths["/api/aardvark/onboarding/discovery"]["post"];
  workspace_notifications_list: AardvarkPaths["/api/aardvark/workspace_notifications"]["get"];
  workspace_notifications_create: AardvarkPaths["/api/aardvark/workspace_notifications"]["post"];
  workspace_notifications_update: AardvarkPaths["/api/aardvark/workspace_notifications/{destination_id}"]["put"];
  workspace_notifications_delete: AardvarkPaths["/api/aardvark/workspace_notifications/{destination_id}"]["delete"];
  workspace_notifications_test: AardvarkPaths["/api/aardvark/workspace_notifications/{destination_id}/test"]["post"];
  workspace_notifications_rotate: AardvarkPaths["/api/aardvark/workspace_notifications/{destination_id}/rotate_secret"]["post"];
  onboarding_update: {
    requestBody: {
      content: { "application/json": { status: "dismissed" | "completed" } };
    };
    responses: { 200: { content: { "application/json": OnboardingState } } };
  };
  severity_rubric_get: AardvarkPaths["/api/aardvark/severity-rubric"]["get"];
  severity_rubric_update: AardvarkPaths["/api/aardvark/severity-rubric"]["put"];
  billing_opt_in_get: AardvarkPaths["/api/aardvark/legacy-user-billing-opt-in"]["get"];
  billing_opt_in_update: AardvarkPaths["/api/aardvark/legacy-user-billing-opt-in"]["put"];
  usage_get: AardvarkPaths["/api/aardvark/usage/"]["get"];
  usage_history: AardvarkPaths["/api/aardvark/usage/history"]["get"];
  canonical_findings_get: WithJsonResponse<
    AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}"]["get"],
    Omit<
      JsonResponse<
        AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}"]["get"]
      >,
      "representative_finding"
    > & {
      /** Authorized report reference; the exact reader also supplies source excerpts. */
      representative_finding_id?: string | null;
    }
  >;
  canonical_findings_feedback: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/feedback"]["post"];
  canonical_findings_history: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/history"]["get"];
  canonical_findings_activity: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/activity"]["get"];
  canonical_findings_duplicate_undo: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/duplicate/undo"]["post"];
  canonical_findings_duplicate: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/duplicate"]["post"];
  canonical_findings_update: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}"]["patch"];
  canonical_findings_assignment_get: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/assignment"]["get"];
  canonical_findings_assignees: AardvarkPaths["/api/aardvark/canonical-findings/assignees"]["get"];
  canonical_findings_assignment_update: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/assignment"]["patch"];
  workspace_canonical_sources: AardvarkPaths["/api/aardvark/v2/findings/{finding_id}/sources"]["get"];
  canonical_findings_severity_update: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/severity"]["patch"];
  canonical_findings_triage_context: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/triage-context"]["get"];
  canonical_findings_sources: WithJsonResponse<
    AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/sources"]["get"],
    Omit<
      JsonResponse<
        AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/sources"]["get"]
      >,
      "items"
    > & {
      items: Array<
        JsonResponse<
          AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/sources"]["get"]
        >["items"][number] & { raw_finding_id: string }
      >;
    }
  >;
  canonical_findings_resolve: AardvarkPaths["/api/aardvark/canonical-findings/resolve/{finding_id}"]["get"];
  canonical_findings_list: AardvarkPaths["/api/aardvark/canonical-findings"]["get"];
  patches_list: AardvarkPaths["/api/aardvark/patches"]["get"];
  canonical_findings_summary: AardvarkPaths["/api/aardvark/canonical-findings/summary"]["get"];
  finding_patches_get: Omit<
    AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/patches"]["get"],
    "parameters"
  > & {
    parameters: {
      path: { finding_id: string };
      query?: { status_only: boolean };
    };
  };
  finding_fix_card_get: {
    parameters: {
      path: { finding_id: string };
      query: { workspace_id: string; known_version?: string };
    };
    responses: {
      200: {
        content: {
          "application/json":
            | FindingFixCard
            | {
                canonical_finding_id: string;
                version: string;
                unchanged: true;
              };
        };
      };
    };
  };
  finding_patch_base_file: {
    parameters: {
      path: { finding_id: string; patch_id: string };
      query: { path: string };
    };
    responses: {
      200: { content: { "application/json": { content: string } } };
    };
  };
  finding_patches_prepare: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/patches"]["post"];
  finding_patches_create_pr: WithChatWorkspace<
    AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/patches/{patch_id}/pr"]["post"]
  >;
  finding_patches_set_status: AardvarkPaths["/api/aardvark/canonical-findings/{finding_id}/patches/{patch_id}/status"]["post"];
  findings_list: WithFindingsV2<
    AardvarkPaths["/api/aardvark/v2/findings"]["get"]
  >;
  findings_summary: WithFindingsV2<
    AardvarkPaths["/api/aardvark/v2/findings/summary"]["get"]
  >;
  findings_get: WithFindingsV2<
    WithJsonResponse<
      AardvarkPaths["/api/aardvark/v2/findings/{finding_id}"]["get"],
      JsonResponse<
        AardvarkPaths["/api/aardvark/v2/findings/{finding_id}"]["get"]
      > & {
        source_excerpts?: RepositorySourceExcerpt[];
      }
    >,
    { view: "report" }
  >;
  findings_patch_get: AardvarkPaths["/api/aardvark/scan-findings/{id}/patch/{task_id}"]["get"];
  canonical_findings_export: AardvarkPaths["/api/aardvark/canonical-findings/export"]["get"];
  findings_export: AardvarkPaths["/api/aardvark/findings/export"]["get"];
  repository_context_get: AardvarkPaths["/api/aardvark/repositories/{repo_id}/context"]["get"];
  repository_context_update: AardvarkPaths["/api/aardvark/repositories/{repo_id}/context"]["put"];
  repository_threat_models_get: AardvarkPaths["/api/aardvark/repositories/{repo_id}/threat-models"]["get"];
  repository_threat_models_update: AardvarkPaths["/api/aardvark/repositories/{repo_id}/threat-models"]["put"];
  scan_threat_models: AardvarkPaths["/api/aardvark/scan-runs/{run_id}/threat-models"]["get"];
  triage_context_list: AardvarkPaths["/api/aardvark/repositories/{repo_id}/triage-context"]["get"];
  triage_context_update: AardvarkPaths["/api/aardvark/repositories/{repo_id}/triage-context/{note_id}"]["patch"];
  findings_update: WithJsonResponse<
    Omit<
      AardvarkPaths["/api/aardvark/scan-findings/{id}"]["patch"],
      "requestBody"
    > & {
      requestBody:
        | AardvarkPaths["/api/aardvark/scan-findings/{id}"]["patch"]["requestBody"]
        | AardvarkPaths["/api/aardvark/findings/{finding_id}"]["patch"]["requestBody"];
    },
    | JsonResponse<AardvarkPaths["/api/aardvark/scan-findings/{id}"]["patch"]>
    | JsonResponse<
        AardvarkPaths["/api/aardvark/findings/{finding_id}"]["patch"]
      >
  >;
  findings_create_pr: AardvarkPaths["/api/aardvark/scan-findings/{id}/pr"]["post"];
  findings_feedback: AardvarkPaths["/api/aardvark/scan-findings/{id}/feedback"]["post"];
  canonical_findings_chat: {
    parameters: { path: { finding_id: string } };
    requestBody: {
      content: {
        "application/json": {
          prompt: string;
          version: number;
          createdTaskId?: string;
        };
      };
    };
    responses: {
      200: {
        content: {
          "application/json": { taskId: string; linked: boolean };
        };
      };
    };
  };
  findings_cloud_fix_start: {
    parameters: { path: { id: string } };
    responses: AardvarkPaths["/api/aardvark/findings/{finding_id}/cloud-fix"]["post"]["responses"];
  };
  /** Coordinate the existing finding, Cloud task, and follow-up link APIs. */
  findings_chat: {
    parameters: AardvarkPaths["/api/aardvark/scan-findings/{id}"]["get"]["parameters"];
    requestBody: {
      content: {
        "application/json": { text: string; createdTaskId?: string };
      };
    };
    responses: {
      200: {
        content: {
          "application/json": {
            taskId: string;
            linked: boolean;
            finding: AardvarkPaths["/api/aardvark/scan-findings/{id}"]["get"]["responses"][200]["content"]["application/json"];
          };
        };
      };
    };
  };
  workflow_definition: AardvarkPaths["/api/aardvark/workflow/definitions/{workflow_id}"]["get"];
  workflow_list: AardvarkPaths["/api/aardvark/workflow/runs"]["get"];
  scan_history: AardvarkPaths["/api/aardvark/scans"]["get"];
  scan_statuses: AardvarkPaths["/api/aardvark/scans/processing_status"]["post"];
  workflow_repositories: AardvarkPaths["/api/aardvark/workflow/runs/repositories"]["get"];
  workflow_get: AardvarkPaths["/api/aardvark/workflow/runs/{run_id}"]["get"];
  workflow_scan_progress: WithJsonResponse<
    AardvarkPaths["/api/aardvark/workflow/runs/{run_id}/progress"]["get"],
    ScanProgress
  >;
  workflow_launch: AardvarkPaths["/api/aardvark/workflow/runs"]["post"];
  environment_configs_list: {
    parameters: {
      query?: { scope?: "user" | "workspace"; cursor?: string; limit?: number };
    };
    responses: {
      200: {
        content: {
          "application/json": {
            data: Array<{
              id: string;
              name: string;
              description?: string | null;
              is_owner?: boolean;
              repository_ids: string[];
            }>;
            next_cursor: string | null;
          };
        };
      };
    };
  };
  workflow_cancel: AardvarkPaths["/api/aardvark/workflow/runs/{run_id}/cancel"]["post"];
  workflow_output: AardvarkPaths["/api/aardvark/workflow/runs/{run_id}/outputs/{output_id}"]["get"];
  workflow_artifact: AardvarkPaths["/api/aardvark/workflow/runs/{run_id}/outputs/{output_id}/artifacts/{artifact_id}"]["get"];
  workflow_schedule_list: AardvarkPaths["/api/aardvark/workflow_schedules"]["get"];
  workflow_schedule_create: AardvarkPaths["/api/aardvark/workflow_schedules"]["post"];
  workflow_schedule_get: AardvarkPaths["/api/aardvark/workflow_schedules/{schedule_id}"]["get"];
  workflow_schedule_update: AardvarkPaths["/api/aardvark/workflow_schedules/{schedule_id}"]["patch"];
  workflow_schedule_delete: AardvarkPaths["/api/aardvark/workflow_schedules/{schedule_id}"]["delete"];
  monitoring_list: AardvarkPaths["/api/aardvark/scan_configurations"]["get"];
  monitoring_metadata: AardvarkPaths["/api/aardvark/scan_configurations/metadata"]["get"];
  monitoring_get: AardvarkPaths["/api/aardvark/scan_configurations/{id}"]["get"];
  monitoring_cost: AardvarkPaths["/api/aardvark/scan_configurations/{id}/cost"]["get"];
  monitoring_create: AardvarkPaths["/api/aardvark/scan_configurations"]["post"];
  monitoring_update: AardvarkPaths["/api/aardvark/scan_configurations/{id}"]["patch"];
  monitoring_delete: AardvarkPaths["/api/aardvark/scan_configurations/{id}"]["delete"];
  monitoring_recover: AardvarkPaths["/api/aardvark/scan_configurations/{id}/recover"]["post"];
  monitoring_scans: AardvarkPaths["/api/aardvark/scan_configurations/{id}/scans"]["get"];
  monitoring_scan_get: WithJsonResponse<
    AardvarkPaths["/api/aardvark/scan_configurations/{id}/scans/{scan_id}"]["get"],
    AardvarkComponents["schemas"]["AardvarkScanListItem"] & {
      commit_report_enabled?: boolean;
    }
  >;
  monitoring_scan_progress: WithJsonResponse<
    AardvarkPaths["/api/aardvark/scan_configurations/{id}/scans/{scan_id}/progress"]["get"],
    ScanProgress
  >;
  repository_coverage: AardvarkPaths["/api/aardvark/repository_coverage"]["get"];
  repository_coverage_stats: AardvarkPaths["/api/aardvark/repository_coverage_stats"]["get"];
  dashboard_repositories: AardvarkPaths["/api/aardvark/dashboard/repositories"]["get"];
  dashboard_findings: AardvarkPaths["/api/aardvark/dashboard/findings"]["get"];
  dashboard_findings_summary: AardvarkPaths["/api/aardvark/dashboard/findings/summary"]["get"];
  dashboard_activity: AardvarkPaths["/api/aardvark/dashboard/activity"]["get"];
  dashboard_fixed_activity: AardvarkPaths["/api/aardvark/dashboard/fixed-activity"]["get"];
  dashboard_scans: AardvarkPaths["/api/aardvark/dashboard/scans"]["get"];
  notifications_validate: AardvarkPaths["/api/aardvark/connectors/slack/workspaces/{slack_team_id}/validate-channel"]["post"];
  notifications_test: AardvarkPaths["/api/aardvark/connectors/slack/workspaces/{slack_team_id}/send-test-notification"]["post"];
  /** Only Codex Slack connections needed to configure a notification destination. */
  notifications_connections: {
    responses: {
      200: {
        content: {
          "application/json": {
            disabled: boolean;
            settingsUrl: string;
            workspaces: Array<{ id: string; name: string; reconnect: boolean }>;
          };
        };
      };
    };
  };
  github_repositories: CodexPaths["/api/codex/github/list-repositories"]["get"];
  github_search: CodexPaths["/api/codex/github/repositories/search/all-installations"]["get"];
  github_get: CodexPaths["/api/codex/github/repositories/{repo_id}"]["get"];
  repository_revision: {
    parameters: {
      query: { repo_id: string; connector_id: string; ref: string };
    };
    responses: { 200: { content: { "application/json": { sha: string } } } };
  };
  repository_branches: {
    parameters: {
      query: { repo_id: string; connector_id: string; search: string };
    };
    responses: {
      200: {
        content: {
          "application/json": {
            branches: { branch: string }[];
            cursor: string | null;
          };
        };
      };
    };
  };
  repository_tree: {
    parameters: {
      query: {
        repo_id: string;
        connector_id?: string;
        revision?: string;
        path?: string;
        directories_only?: boolean;
        name_query?: string;
        offset?: number;
      };
    };
    responses: {
      200: {
        content: {
          "application/json": {
            revision: string;
            branch: string;
            entries: Array<{
              path: string;
              kind:
                | "directory"
                | "file"
                | "symlink"
                | "submodule"
                | "unsupported";
            }>;
            next_offset: number | null;
          };
        };
      };
    };
  };
  repository_paths_validate: {
    parameters: {
      query: {
        repo_id: string;
        connector_id?: string;
        revision: string;
        paths: string[];
      };
    };
    responses: {
      200: {
        content: {
          "application/json": {
            revision: string;
            problems: Array<{
              path: string;
              reason: "missing" | "symlink" | "submodule" | "unsupported";
            }>;
          };
        };
      };
    };
  };
  repository_policies: {
    parameters: { query: { repo_id: string; connector_id?: string } };
    responses: {
      200: {
        content: {
          "application/json": {
            revision: string;
            branch: string;
            files: string[];
            incomplete: boolean;
          };
        };
      };
    };
  };
  repository_policy_file: {
    parameters: {
      query: {
        repo_id: string;
        connector_id?: string;
        revision: string;
        path: string;
      };
    };
    responses: {
      200: {
        content: {
          "application/json": {
            revision: string;
            path: string;
            content: string;
          };
        };
      };
    };
  };
  github_access: {
    parameters: { query?: { connector_id?: string } };
    responses: {
      200: {
        content: { "application/json": { installation_url: string | null } };
      };
    };
  };
  environments_list: WithJsonResponse<
    CodexPaths["/api/codex/environments"]["get"],
    Array<CloudEnvironmentSummary>
  >;
  environments_search: WithJsonResponse<
    CodexPaths["/api/codex/environments/search"]["get"],
    { items: Array<CloudEnvironmentSummary>; cursor?: string | null }
  >;
  /** CSC's existing default environment setup, with the body chosen by the server. */
  environments_create_default: {
    parameters: CodexPaths["/api/codex/github/repositories/{repo_id}"]["get"]["parameters"];
    responses: { 200: { content: { "application/json": { id: string } } } };
  };
};

export type DefenseFactoryOperation = keyof DefenseFactoryApi;

type OperationParameters<T> = T extends { parameters: infer P }
  ? Record<never, never> extends P
    ? { parameters?: P }
    : { parameters: P }
  : { parameters?: never };

type OperationBody<T> = T extends {
  requestBody: { content: { "application/json": infer Body } };
}
  ? { requestBody: Body }
  : T extends {
        requestBody?: { content: { "application/json": infer Body } };
      }
    ? { requestBody?: Body }
    : { requestBody?: never };

export type DefenseFactoryRequest<
  Operation extends DefenseFactoryOperation = DefenseFactoryOperation,
> = {
  [Key in Operation]: { operation: Key } & OperationParameters<
    DefenseFactoryApi[Key]
  > &
    OperationBody<DefenseFactoryApi[Key]> &
    (Key extends "workflow_artifact"
      ? { filename?: string; download?: boolean }
      : Record<never, never>);
}[Operation];

type JsonResponse<T> = T extends { responses: infer Responses }
  ? {
      [Status in keyof Responses]: Status extends 200 | 201 | 202 | 204
        ? Responses[Status] extends {
            content: { "application/json": infer Body };
          }
          ? Body
          : undefined
        : never;
    }[keyof Responses]
  : never;

/** Small previews are inline; full downloads use a short-lived file grant. */
export type DefenseFactoryFile = {
  contentType: string;
  fileName: string | null;
} & ({ base64: string } | { downloadUrl: string });

export type DefenseFactoryResponse<Operation extends DefenseFactoryOperation> =
  Operation extends "findings_export" | "canonical_findings_export"
    ? DefenseFactoryFile & { findingCount?: number }
    : Operation extends "workflow_artifact"
      ? DefenseFactoryFile
      : Operation extends "findings_patch_get"
        ? JsonResponse<DefenseFactoryApi[Operation]> | DefenseFactoryFile
        : JsonResponse<DefenseFactoryApi[Operation]>;

export type DefenseFactoryClient = {
  request<Operation extends DefenseFactoryOperation>(
    request: DefenseFactoryRequest<Operation>,
  ): Promise<DefenseFactoryResponse<Operation>>;
};

/** Service responses must provide every field consumed by the host upload lifecycle. */
type VerifyUploadResponses<
  T extends Pick<
    DefenseFactoryImportTransferMetadata,
    "context" | "upload" | "part" | "file"
  > & { context: DefenseFactoryImportContext },
> = T;
export type VerifiedImportUploadResponses = VerifyUploadResponses<{
  context: AardvarkComponents["schemas"]["ImportContext"];
  upload: AardvarkComponents["schemas"]["FindingUpload"];
  part: AardvarkComponents["schemas"]["FindingUploadPart"];
  file: AardvarkComponents["schemas"]["ImportFile"];
}>;

/** Host requests must remain accepted by the generated service contract. */
type VerifyUploadRequests<
  T extends {
    create: AardvarkComponents["schemas"]["CreateFindingUpload"];
    complete: AardvarkComponents["schemas"]["CompleteFindingUpload"];
  },
> = T;
export type VerifiedImportUploadRequests = VerifyUploadRequests<
  Pick<DefenseFactoryImportTransferMetadata, "create" | "complete">
>;
