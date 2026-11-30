import { DefenseFactoryRequestError, securityClient } from "./client";
import type { DefenseFactoryRequest, DefenseFactoryResponse } from "./contract";
import {
  clearPendingAssessment,
  pendingAssessment,
  savePendingAssessment,
} from "./pending-assessment-request";
import type { PrivateImportIdentity } from "./private-import-scope";

type Report = DefenseFactoryResponse<"imported_findings_get">;
type Start = DefenseFactoryRequest<"imported_findings_assessments_create">;

export const PRIVATE_BATCH_ASSESSMENT_LIMIT = 10;
export const PRIVATE_BATCH_ASSESSMENT_CONCURRENCY = 4;

export type PrivateAssessmentIneligibility =
  | "repository-unconfirmed"
  | "revision-unconfirmed"
  | "selection-changed"
  | "pending-selection-mismatch"
  | "selection-limit";

export type ConfirmedPrivateAssessmentSelection = {
  contextVersion: string;
  observationId: string;
  observationVersion: number;
  associationVersion: number;
  target: Start["requestBody"]["target"];
};

export type SelectedPrivateFinding = {
  id: string;
  title: string;
  eligibility:
    | {
        status: "eligible";
        selection: ConfirmedPrivateAssessmentSelection;
      }
    | { status: "ineligible"; reason: PrivateAssessmentIneligibility };
};

export type PrivateBatchAssessmentOutcome =
  | { status: "started"; assessmentId: string }
  | { status: "ineligible"; reason: PrivateAssessmentIneligibility }
  | { status: "failed" };

export type PrivateBatchAssessmentProgress =
  | { status: "waiting" | "starting" }
  | PrivateBatchAssessmentOutcome;

export function privateAssessmentEligibility({
  report,
  confirmed,
}: {
  report: Report;
  confirmed?: ConfirmedPrivateAssessmentSelection;
}): SelectedPrivateFinding {
  const title = report.observation.evidence.title;
  const ineligible = (
    reason: PrivateAssessmentIneligibility,
  ): SelectedPrivateFinding => ({
    id: report.id,
    title,
    eligibility: { status: "ineligible", reason },
  });
  if (!confirmed) return ineligible("repository-unconfirmed");
  if (!/^[0-9a-f]{40}$/.test(confirmed.target.commit_sha))
    return ineligible("revision-unconfirmed");
  if (
    !confirmed.contextVersion ||
    confirmed.observationId !== report.observation.id ||
    confirmed.observationVersion !== report.observation.version ||
    confirmed.associationVersion !== report.association.version ||
    !report.association.targets.some(
      (target) =>
        target.type === "repository" &&
        target.repo_id === confirmed.target.repo_id &&
        target.repo_connector_id === confirmed.target.repo_connector_id,
    )
  )
    return ineligible("selection-changed");
  return {
    id: report.id,
    title,
    eligibility: {
      status: "eligible",
      selection: {
        ...confirmed,
        target: {
          repo_id: confirmed.target.repo_id,
          repo_connector_id: confirmed.target.repo_connector_id,
          commit_sha: confirmed.target.commit_sha,
        },
      },
    },
  };
}

function requestMatchesSelection(
  request: Start,
  findingId: string,
  selection: ConfirmedPrivateAssessmentSelection,
) {
  const body = request.requestBody;
  return (
    request.parameters.path.imported_finding_id === findingId &&
    body.context_version === selection.contextVersion &&
    body.observation_id === selection.observationId &&
    body.observation_version === selection.observationVersion &&
    body.association_version === selection.associationVersion &&
    body.target.repo_id === selection.target.repo_id &&
    body.target.repo_connector_id === selection.target.repo_connector_id &&
    body.target.commit_sha === selection.target.commit_sha
  );
}

function prepareRequest(
  scope: PrivateImportIdentity,
  finding: SelectedPrivateFinding & {
    eligibility: Extract<
      SelectedPrivateFinding["eligibility"],
      { status: "eligible" }
    >;
  },
): Start | PrivateBatchAssessmentOutcome {
  const existing = pendingAssessment(scope, finding.id);
  if (existing) {
    return requestMatchesSelection(
      existing,
      finding.id,
      finding.eligibility.selection,
    )
      ? existing
      : { status: "ineligible", reason: "pending-selection-mismatch" };
  }
  const selection = finding.eligibility.selection;
  const request: Start = {
    operation: "imported_findings_assessments_create",
    parameters: { path: { imported_finding_id: finding.id } },
    requestBody: {
      request_id: crypto.randomUUID(),
      context_version: selection.contextVersion,
      observation_id: selection.observationId,
      observation_version: selection.observationVersion,
      association_version: selection.associationVersion,
      target: selection.target,
    },
  };
  try {
    savePendingAssessment(scope, request);
    return request;
  } catch {
    return { status: "failed" };
  }
}

function responseMatchesRequest(
  response: DefenseFactoryResponse<"imported_findings_assessments_create">,
  request: Start,
) {
  const { imported_finding_id: findingId } = request.parameters.path;
  return (
    response.id.length > 0 &&
    response.imported_finding_id === findingId &&
    response.source.imported_finding_id === findingId &&
    response.source.observation_id === request.requestBody.observation_id &&
    response.source.observation_version ===
      request.requestBody.observation_version &&
    response.source.association_version ===
      request.requestBody.association_version &&
    response.target.repo_id === request.requestBody.target.repo_id &&
    response.target.repo_connector_id ===
      request.requestBody.target.repo_connector_id &&
    response.target.commit_sha === request.requestBody.target.commit_sha
  );
}

function definitiveSelectionError(error: unknown) {
  return (
    error instanceof DefenseFactoryRequestError &&
    ([400, 401, 403, 404, 409, 412, 422].includes(error.status ?? 0) ||
      ["unauthenticated", "permission_denied", "not_found"].includes(
        error.category ?? "",
      ))
  );
}

export async function assessSelectedPrivateFindings({
  findings,
  scope,
  signal,
  onProgress,
}: {
  findings: readonly SelectedPrivateFinding[];
  scope: PrivateImportIdentity;
  signal?: AbortSignal;
  onProgress?: (
    findingId: string,
    progress: PrivateBatchAssessmentProgress,
  ) => void;
}): Promise<Map<string, PrivateBatchAssessmentOutcome>> {
  const results = new Map<string, PrivateBatchAssessmentOutcome>();
  const unique = [
    ...new Map(findings.map((finding) => [finding.id, finding])).values(),
  ];
  const eligible: Array<
    SelectedPrivateFinding & {
      eligibility: Extract<
        SelectedPrivateFinding["eligibility"],
        { status: "eligible" }
      >;
    }
  > = [];
  for (const finding of unique) {
    if (finding.eligibility.status === "ineligible") {
      const outcome: PrivateBatchAssessmentOutcome = {
        status: "ineligible",
        reason: finding.eligibility.reason,
      };
      results.set(finding.id, outcome);
      onProgress?.(finding.id, outcome);
    } else if (eligible.length >= PRIVATE_BATCH_ASSESSMENT_LIMIT) {
      const outcome: PrivateBatchAssessmentOutcome = {
        status: "ineligible",
        reason: "selection-limit",
      };
      results.set(finding.id, outcome);
      onProgress?.(finding.id, outcome);
    } else {
      eligible.push(
        finding as SelectedPrivateFinding & {
          eligibility: Extract<
            SelectedPrivateFinding["eligibility"],
            { status: "eligible" }
          >;
        },
      );
      onProgress?.(finding.id, { status: "waiting" });
    }
  }

  async function start(
    finding: (typeof eligible)[number],
  ): Promise<PrivateBatchAssessmentOutcome> {
    if (signal?.aborted) return { status: "failed" };
    onProgress?.(finding.id, { status: "starting" });
    const request = prepareRequest(scope, finding);
    if ("status" in request) return request;
    try {
      const response = await securityClient.request(request);
      if (!responseMatchesRequest(response, request))
        return { status: "failed" };
      if (signal?.aborted) return { status: "failed" };
      return { status: "started", assessmentId: response.id };
    } catch (error) {
      if (!definitiveSelectionError(error)) return { status: "failed" };
      clearPendingAssessment(scope, request);
      return { status: "ineligible", reason: "selection-changed" };
    }
  }

  for (
    let offset = 0;
    offset < eligible.length && !signal?.aborted;
    offset += PRIVATE_BATCH_ASSESSMENT_CONCURRENCY
  ) {
    await Promise.all(
      eligible
        .slice(offset, offset + PRIVATE_BATCH_ASSESSMENT_CONCURRENCY)
        .map(async (finding) => {
          const outcome = await start(finding);
          results.set(finding.id, outcome);
          onProgress?.(finding.id, outcome);
        }),
    );
  }
  for (const finding of eligible) {
    if (!results.has(finding.id)) results.set(finding.id, { status: "failed" });
  }
  return results;
}
