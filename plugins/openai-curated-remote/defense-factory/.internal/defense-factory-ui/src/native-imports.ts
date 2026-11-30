import {
  type DefenseFactoryBridge as ReleasedBridge,
  type DefenseFactoryImportContext as ReleasedImportContext,
  type DefenseFactoryImportFiles as ReleasedImportFiles,
  type DefenseFactoryImportJobResult,
  defenseFactoryImportJobRequestSchema as releasedJobRequestSchema,
  defenseFactoryImportJobSchema,
  defenseFactorySavedImportJobSchema,
  scannerIntakeStatus,
  scannerReviewedTargets,
} from "@oai/first-party-plugin-bridge/defense-factory";
import { z } from "zod";

import type {
  ScannerImportIntent,
  ScannerImportResult,
} from "./native-scanner-imports";

export {
  scannerImportIntent,
  type ScannerImportIntent,
  type ScannerImportResult,
} from "./native-scanner-imports";

export type EndorConnectionIntent =
  | { operation: "connect" }
  | { operation: "replace" | "disconnect"; connection_id: string };

export type EndorConnectionStatus =
  "saved" | "disconnected" | "cancelled" | "refresh_required" | "unavailable";

export type ScannerSetupRequest = {
  provider: "wiz" | "snyk" | "endor";
} & (
  | { setupReference: string; reauthorizeLinkId?: never }
  | { reauthorizeLinkId: string; setupReference?: never }
);

export interface DefenseFactoryBridge extends Omit<
  ReleasedBridge,
  "getImportFiles"
> {
  getImportFiles(): Promise<DefenseFactoryImportFiles | null>;
  disconnectSnykApiKey?(
    connectionId: string,
  ): Promise<{ status: EndorConnectionStatus }>;
  connectSnykApiKey?(): Promise<{ status: EndorConnectionStatus }>;
  manageEndorConnection?(
    intent: EndorConnectionIntent,
  ): Promise<{ status: EndorConnectionStatus }>;
  /** Opens the native setup for a scanner the host advertises. */
  connectScanner?(
    params: ScannerSetupRequest,
  ): Promise<
    { status: "connected"; linkId: string } | { status: "cancelled" | "relist" }
  >;
}

const importTextId = releasedJobRequestSchema.shape.source.shape.source_key;
export const maxTargetsPerGroup = 16;
export const exactAssessmentTarget = z.strictObject({
  repo_id: importTextId,
  repo_connector_id: importTextId,
  commit_sha: z.string().regex(/^[0-9a-f]{40}$/),
});

export const defenseFactoryImportJobRequestSchema =
  releasedJobRequestSchema.safeExtend({
    // Older hosts with the file-target picker accept an explicitly selected group.
    target_selection: scannerReviewedTargets.optional(),
  });

export type DefenseFactoryImportJobRequest = z.infer<
  typeof defenseFactoryImportJobRequestSchema
>;

const importRowCount = defenseFactoryImportJobSchema.shape.counts.shape.created;

const visiblePublicationCounts = z
  .strictObject({
    memberships: importRowCount,
    canonical_findings: importRowCount,
    created: importRowCount,
    attached: importRowCount,
    outcome_unrecorded: importRowCount,
  })
  .refine(
    (value) =>
      value.created + value.attached + value.outcome_unrecorded ===
        value.memberships && value.canonical_findings <= value.memberships,
  );

const importJobSummary = z.union([
  z.strictObject({ state: z.enum(["building", "unavailable"]) }),
  z.strictObject({
    state: z.literal("ready"),
    dispositions: z.strictObject({
      reportable: importRowCount,
      suppressed: importRowCount,
      not_applicable: importRowCount,
      deferred: importRowCount,
    }),
    needs_mapping: importRowCount,
    visible_publication: visiblePublicationCounts.nullable(),
  }),
]);

/** By-ID receipts also identify structured imports and retries accepted in the product. */
export const defenseFactoryImportJobReadSchema =
  defenseFactorySavedImportJobSchema.extend({
    summary: importJobSummary.optional(),
    input: z.discriminatedUnion("type", [
      defenseFactoryImportJobSchema.shape.input.extend({
        format: z.string().optional(),
      }),
      z.object({
        type: z.literal("findings"),
        record_count: z.number().int().min(1).max(1000),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
      }),
      z.object({
        type: z.literal("retry"),
        import_id: defenseFactoryImportJobSchema.shape.id,
      }),
    ]),
  });

export type DefenseFactoryImportJobReadResult =
  | { status: "ok"; job: z.infer<typeof defenseFactoryImportJobReadSchema> }
  | ImportJobFailure;

export interface DefenseFactoryImportJobs {
  submitJob(
    request: DefenseFactoryImportJobRequest,
  ): Promise<DefenseFactoryImportJobResult>;
  getJob(
    id: string,
    contextVersion: string,
    query?: { include_summary?: boolean },
  ): Promise<DefenseFactoryImportJobReadResult>;
}

type ImportJobFailure = Extract<
  DefenseFactoryImportJobResult,
  { status: "failed" }
>;

type ImportPageQuery = { limit?: number; page?: string };

type ImportJobQuery = ImportPageQuery &
  (
    | {
        provider: DefenseFactoryImportJobRequest["source"]["provider"];
        source_key?: string;
      }
    | { provider?: never; source_key?: never }
  );

type ImportPage<T> = {
  object: "page";
  data: T[];
  has_more: boolean;
  next: string | null;
};

type ImportActivityJob = {
  id: string;
  scan_provider?: z.infer<
    typeof defenseFactoryImportJobReadSchema.shape.scan_provider
  >;
  request_id: string;
  source: DefenseFactoryImportJobRequest["source"];
  format: string;
  input:
    | { type: "file"; file_id: string; format: string }
    | { type: "findings"; record_count: number; sha256: string }
    | { type: "retry"; import_id: string };
  status: z.infer<typeof defenseFactoryImportJobSchema>["status"];
  counts: {
    total: number | null;
    discovered: number;
    created: number;
    updated: number;
    unchanged: number;
    error: number;
    unprocessed: number;
  };
  created_at: number;
  finished_at: number | null;
};

type ImportAssessmentSource = {
  imported_finding_id: string;
  observation_id: string;
  observation_version: number;
  association_id: string;
  association_version: number;
};

type ImportAssessmentTarget = z.infer<typeof exactAssessmentTarget>;

export type DefenseFactoryImportAssessment = {
  id: string;
  object: "security.imported_finding_assessment";
  imported_finding_id: string;
  source: ImportAssessmentSource;
  target: ImportAssessmentTarget;
  status:
    | "preparing_input"
    | "queued"
    | "preparing"
    | "running"
    | "validating_output"
    | "cancel_requested"
    | "completed"
    | "failed"
    | "canceled";
  failure_message?: string | null;
  run_id: string | null;
  output_id: string | null;
  created_at: number;
  assessment: {
    input_sha256: string;
    source: ImportAssessmentSource;
    target: ImportAssessmentTarget;
    method: "static";
    disposition: "reportable" | "suppressed" | "not_applicable" | "deferred";
    confidence: "high" | "medium" | "low";
    rationale: string;
    locations: { path: string; line: number | null }[];
    supporting_evidence: string[];
    counterevidence: string[];
    proof_gaps: string[];
    context_used: string[];
  } | null;
};

type ImportActivityRow = {
  intake_status?: z.infer<typeof scannerIntakeStatus> | null;
  intake_assessment_id?: string | null;
  record: { record_index: number; pointer: string | null };
  outcome: "created" | "updated" | "unchanged" | "error" | "unprocessed";
  source_finding_id: string | null;
  title: string | null;
  imported_finding_id: string | null;
  observation_id: string | null;
  canonical_finding_id: string | null;
  membership_id?: string | null;
  publication_outcome?: "created" | "attached" | null;
  assessment_reserved?: true | null;
  assessment?: DefenseFactoryImportAssessment | null;
  version: number | null;
  error: { message: string; code: string | null } | null;
  warnings: string[];
};

type TargetGroupMember = {
  record_index: number;
  imported_finding_id: string;
  observation_id: string;
  observation_version: number;
  association_version: number;
  target: ImportAssessmentTarget | null;
};

type TargetGroup = {
  group_id: string;
  group_version: string;
  members: TargetGroupMember[];
  next_group_id: string | null;
};

type TargetGroupConfirmation = {
  request_id: string;
  members: TargetGroupMember[];
};

export interface DefenseFactoryReportActivity {
  listJobs(
    query: ImportJobQuery,
    contextVersion: string,
  ): Promise<
    | {
        status: "ok";
        page: ImportPage<ImportActivityJob> & {
          source_checkpoint: string | null;
        };
      }
    | ImportJobFailure
  >;
  listJobResults(
    importId: string,
    query: ImportPageQuery & {
      include_publication_grants?: boolean;
      publication_grants_page?: string;
    },
    contextVersion: string,
  ): Promise<
    | {
        status: "ok";
        page: ImportPage<ImportActivityRow> & {
          assessments_included?: true | null;
          publication_grants?: {
            data: {
              request_id: string;
              execution_expires_at: string;
              audience_workspace_id: string;
              evidence: DefenseFactoryReportPublicationPermission["evidence"];
              destination_count: number;
            }[];
            next: string | null;
          };
        };
      }
    | ImportJobFailure
  >;
}

export interface DefenseFactoryRowAssessmentHistory {
  listJobResultAssessments(
    importId: string,
    recordIndex: number,
    query: ImportPageQuery & { include_retry_eligibility?: boolean },
    contextVersion: string,
  ): Promise<
    | {
        status: "ok";
        page: {
          record_index: number;
          retryable_assessment_id?: string | null;
          data: (
            | { state: "available"; assessment: DefenseFactoryImportAssessment }
            | { state: "no_result" | "unavailable"; assessment?: never }
          )[];
          next: string | null;
        };
      }
    | ImportJobFailure
  >;
}

export interface DefenseFactoryRowAssessmentRetry {
  retryJobResultAssessment(
    importId: string,
    recordIndex: number,
    request: {
      request_id: string;
      context_version: string;
      expected_assessment_id: string;
    },
  ): Promise<
    | { status: "ok"; assessment: DefenseFactoryImportAssessment }
    | ImportJobFailure
  >;
}

type ReportPublicationDestination = {
  type?: "repository";
  repo_id: string;
  repo_connector_id: string;
  environment_id: string;
};

export type DefenseFactoryReportPublicationPermission = {
  request_id: string;
  import_id: string;
  audience_workspace_id: string;
  evidence: "assessed_finding_and_source_v1";
  destinations: ReportPublicationDestination[];
};

export interface DefenseFactoryReportPublication {
  grantReportPublication(
    importId: string,
    permission: DefenseFactoryReportPublicationPermission,
    contextVersion: string,
  ): Promise<
    | {
        status: "ok";
        grant: {
          permission: DefenseFactoryReportPublicationPermission;
          granted_at: string;
          revoked_at: string | null;
          execution_expires_at: string;
        };
      }
    | ImportJobFailure
  >;
  revokeReportPublication(
    importId: string,
    requestId: string,
    contextVersion: string,
  ): Promise<{ status: "ok" } | ImportJobFailure>;
}

export interface DefenseFactoryFileTargetPreview {
  getFileTargetPreview(
    fileId: string,
    query: {
      format: string;
      file_sha256: string;
      group_id: string;
      adapter_revision?: string;
    },
    contextVersion: string,
  ): Promise<
    | {
        status: "ok";
        preview: {
          file_id: string;
          file_sha256: string;
          format: string;
          adapter_revision: string;
          group_id: string;
          members: Array<{
            record_index: number;
            source_finding_id: string | null;
            title: string | null;
            group_hint: string | null;
          }>;
          next_group_id: string | null;
        };
      }
    | ImportJobFailure
  >;
}

export interface DefenseFactoryImportTargetGroups {
  getTargetGroups(
    importId: string,
    groupId: string,
    contextVersion: string,
  ): Promise<{ status: "ok"; group: TargetGroup } | ImportJobFailure>;
  confirmTargetGroup(
    importId: string,
    groupId: string,
    request: TargetGroupConfirmation & {
      context_version: string;
      group_version: string;
    },
  ): Promise<
    { status: "ok"; confirmation: TargetGroupConfirmation } | ImportJobFailure
  >;
}

export type DefenseFactoryImportContext = ReleasedImportContext & {
  limits: ReleasedImportContext["limits"] & {
    max_direct_file_bytes?: number;
  };
  /** The host can request a private job summary for the current context. */
  nativeJobSummaryVersion?: 1;
  /** Both report list and per-report results are available on this host. */
  nativeActivityVersion?: 1;
  /** Both target-group read and confirmation are available on this host. */
  nativeTargetGroupVersion?: 1;
  /** Staged originals can be previewed before a job is submitted. */
  nativeFileTargetPreviewVersion?: 1;
  /** This host can read earlier private assessments for an original row. */
  nativeRowAssessmentHistoryVersion?: 1;
  /** The host can read retry eligibility and retry a failed assessment for one row. */
  nativeRowAssessmentRetryVersion?: 1;
  /** This host can stream and recover a report on the qualified multipart route. */
  nativeMultipartUploadVersion?: 1;
  /** The creator can list and revoke their existing permissions for a report. */
  nativeReportPublicationManagementVersion?: 1;
  /** The signed grant and qualified regional publication worker are available. */
  nativeReportPublicationVersion?: 1;
  /** The pinned Wiz connection sheet is available in this host. */
  nativeScannerConnectionVersion?: 1;
  /** First-time setup verifies the signed reference from scanner discovery. */
  nativeScannerSetupReferenceVersion?: 1;
  nativeSnykConnectionVersion?: 1;
  nativeEndorConnectionVersion?: 1;
  nativeSnykApiKeyConnectionVersion?: 1;
  /** This host can ask Aardvark for the signed member’s scanner capabilities. */
  nativeScannerImportVersion?: 1;
  can_assess_after_import?: boolean;
};

export interface DefenseFactoryImportFiles
  extends
    Omit<ReleasedImportFiles, "getContext" | "getJob" | "submitJob">,
    Partial<DefenseFactoryImportJobs>,
    Partial<DefenseFactoryReportActivity>,
    Partial<DefenseFactoryRowAssessmentHistory>,
    Partial<DefenseFactoryRowAssessmentRetry>,
    Partial<DefenseFactoryFileTargetPreview>,
    Partial<DefenseFactoryReportPublication>,
    Partial<DefenseFactoryImportTargetGroups> {
  scannerImport?(intent: ScannerImportIntent): Promise<ScannerImportResult>;
  getContext(): Promise<DefenseFactoryImportContext>;
}
