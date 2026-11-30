import {
  defenseFactoryImportJobRequestSchema,
  githubAdvisoryIds,
  githubAdvisoryReview,
  githubAdvisorySubmission,
  repositoryScannerScope,
  matchesRepositoryScannerScope,
  repositoryScannerConfirmation,
  repositoryScannerReview,
  repositoryScannerProgress,
  scannerAssessmentReview,
  scannerIntakePublication,
  scannerProjectCheckout,
} from "@oai/first-party-plugin-bridge/defense-factory";
import { z } from "zod";

const provider = z.enum(["wiz", "snyk", "endor"]);
const selectionProvider = z.enum(["wiz", "snyk", "endor", "github"]);
const id = z.string().min(1).max(512);
const cursor = z.string().min(1).max(4096);
const link = z.strictObject({ provider, link_id: id });
const project = link.extend({ project_id: id });
const wizFilters = z.strictObject({
  repository: z
    .strictObject({
      tenant_id: z.string().uuid(),
      repository_id: z.string().uuid(),
    })
    .optional(),
  vulnerability_external_id: z
    .string()
    .regex(/^CVE-[0-9]{4}-[0-9]{4,12}$/)
    .optional(),
  severity: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).optional(),
  has_fix: z.boolean().optional(),
});
const selection = project.extend({
  selection_token: z.string().min(1).max(128),
});
const submission = selection.extend({ request_id: z.string().uuid() });
const target = z.strictObject({
  repo_id: id,
  repo_connector_id: id,
  commit_sha: z.string().regex(/^[0-9a-f]{40}$/),
});

export const scannerImportIntent = z
  .discriminatedUnion("operation", [
    z.strictObject({
      operation: z.literal("connections"),
      provider: selectionProvider,
    }),
    repositoryScannerScope.extend({ operation: z.literal("reviewRepository") }),
    repositoryScannerConfirmation.extend({
      operation: z.literal("submitRepository"),
    }),
    z.strictObject({
      operation: z.literal("repositoryStatus"),
      provider: z.literal("github").optional(),
      request_id: z.uuid(),
    }),
    z.strictObject({
      operation: z.enum(["wizDeviceBegin", "wizDevicePoll"]),
      provider: z.literal("wiz"),
      tenant_id: z.string().uuid().optional(),
      request_id: z.string().uuid(),
    }),
    z.strictObject({
      operation: z.literal("wizDeviceDisconnect"),
      provider: z.literal("wiz"),
      link_id: id,
    }),
    link.extend({
      operation: z.literal("capabilities"),
      provider: selectionProvider,
    }),
    link.extend({
      operation: z.literal("organizations"),
      provider: z.literal("snyk"),
    }),
    link.extend({
      operation: z.literal("projects"),
      org_id: z.string().uuid().optional(),
      cursor: cursor.optional(),
    }),
    project.extend({
      operation: z.literal("preview"),
      wiz_filters: wizFilters.optional(),
      cursor: cursor.optional(),
      selection_token: selection.shape.selection_token.optional(),
    }),
    z.strictObject({
      operation: z.literal("reviewFile"),
      request_id: z.string().uuid(),
      source: defenseFactoryImportJobRequestSchema.shape.source,
      input: defenseFactoryImportJobRequestSchema.shape.input,
    }),
    z.strictObject({
      operation: z.literal("reviewGithubAdvisories"),
      request_id: z.string().uuid(),
      advisory_ids: githubAdvisoryIds,
      project_checkout: scannerProjectCheckout,
    }),
    submission.extend({
      operation: z.literal("reviewSelection"),
      reviewed_groups: scannerAssessmentReview.shape.groups.optional(),
      finding_checkouts: z
        .record(z.string(), scannerProjectCheckout)
        .optional(),
      project_checkout: scannerProjectCheckout.optional(),
      wiz_filters: wizFilters.optional(),
      occurrence_ids: z.array(id).min(1).max(10_000),
    }),
    submission.extend({
      operation: z.literal("submit"),
      provider: selectionProvider,
      reviewed_groups: scannerAssessmentReview.shape.groups.optional(),
      finding_checkouts: z
        .record(z.string(), scannerProjectCheckout)
        .optional(),
      project_checkout: scannerProjectCheckout.optional(),
      wiz_filters: wizFilters.optional(),
      occurrence_ids: z.array(id).min(1).max(10_000),
      assess_after_import: z.boolean(),
      assessment_version: z
        .string()
        .regex(/^[0-9a-f]{64}$/)
        .optional(),
      publication: scannerIntakePublication.optional(),
      target_choices: z.record(id, target).optional(),
    }),
    z.strictObject({
      operation: z.literal("revokePublication"),
      import_id: z.string().regex(/^import_[0-9a-f]{32}$/),
      context_version: z.string().min(1).max(4096),
    }),
    submission.extend({
      operation: z.literal("recover"),
      provider: selectionProvider,
    }),
  ])
  .refine((intent) => {
    if (
      (intent.operation === "reviewRepository" ||
        intent.operation === "submitRepository") &&
      !matchesRepositoryScannerScope(intent)
    )
      return false;
    if (
      intent.operation === "submit" &&
      intent.provider === "github" &&
      !githubAdvisorySubmission.safeParse(intent).success
    )
      return false;
    if (
      "wiz_filters" in intent &&
      intent.wiz_filters &&
      intent.provider !== "wiz"
    )
      return false;
    if (
      intent.operation === "preview" &&
      intent.cursor !== undefined &&
      intent.selection_token === undefined
    )
      return false;
    if (intent.operation === "projects") {
      return intent.org_id === undefined || intent.provider === "snyk";
    }
    if (intent.operation !== "submit") return true;
    const rows = new Set(intent.occurrence_ids);
    if (rows.size !== intent.occurrence_ids.length) return false;
    if (intent.target_choices === undefined) return true;
    const targets = Object.keys(intent.target_choices);
    return (
      intent.assess_after_import &&
      targets.length > 0 &&
      targets.length <= 16 &&
      targets.every((row) => rows.has(row))
    );
  });

export type ScannerImportIntent = z.infer<typeof scannerImportIntent>;

/** Only chooser metadata or an accepted job identifier crosses back to the widget. */
export type ScannerImportResult =
  | {
      status: "repositoryReview";
      review: z.infer<typeof repositoryScannerReview>;
    }
  | {
      status: "repositoryProgress";
      progress: z.infer<typeof repositoryScannerProgress>;
    }
  | {
      status: "githubAdvisoryReview";
      review: z.infer<typeof githubAdvisoryReview>;
    }
  | { status: "review"; review: z.infer<typeof scannerAssessmentReview> }
  | {
      status: "wizDevice";
      device: {
        status:
          | "started"
          | "pending"
          | "connected"
          | "expired"
          | "denied"
          | "disconnected";
        request_id?: string | null;
        expires_at?: string | null;
        verification_uri_complete?: string | null;
        retry_after_seconds?: number | null;
      };
    }
  | {
      status: "capabilities";
      can_browse: boolean;
      can_submit: boolean;
      can_assess_after_import: boolean;
      can_import_repository?: boolean;
    }
  | {
      status: "connections";
      connection: {
        provider: Extract<
          ScannerImportIntent,
          { operation: "connections" }
        >["provider"];
        status: "available" | "disabled" | "unregistered" | "unavailable";
        app_id: string | null;
        can_open_setup?: boolean;
        can_open_apps_connect?: boolean;
        can_connect_wiz_device?: boolean;
        can_connect_snyk_api_key?: boolean;
        setup_reference?: string | null;
        can_submit_selection?: boolean;
        submit_unavailable_reason?: string;
        links: {
          link_id: string;
          tenant_id?: string | null;
          label: string;
          status:
            "linked" | "reauth_required" | "insufficient_scope" | "unavailable";
          can_submit_selection?: boolean;
          submit_unavailable_reason?: string | null;
        }[];
      };
    }
  | { status: "organizations"; organizations: { id: string; name: string }[] }
  | {
      status: "projects";
      projects: { id: string; name: string }[];
      next_cursor: string | null;
    }
  | {
      status: "preview";
      selection_token: string;
      occurrences: { id: string; title: string }[];
      next_cursor: string | null;
      wiz_view?: { occurrence_ids: string[]; unsupported_count: number } | null;
    }
  | { status: "revoked" }
  | {
      status: "accepted";
      import_id: string;
      request_id: string;
      publication_scope_recorded?: true;
    }
  | { status: "pending"; retryAfterMs: number }
  | {
      status: "failed";
      httpStatus: number;
      code: string;
      retryAfterMs?: number;
    };
