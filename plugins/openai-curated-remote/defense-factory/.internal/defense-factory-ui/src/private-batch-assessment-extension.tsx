import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { useCloud } from "./app-context";
import { securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import type { PrivateImportIdentity } from "./private-import-scope";
import {
  privateAssessmentEligibility,
  type PrivateAssessmentIneligibility,
  type SelectedPrivateFinding,
} from "./private-batch-assessment";
import {
  PrivateBatchAssessmentCheckbox,
  PrivateBatchAssessmentRowProgress,
  PrivateBatchAssessmentToolbar,
  usePrivateBatchAssessmentController,
} from "./private-batch-assessment-toolbar";
import type {
  RawFindingSummary,
  RawFindingsExtension,
} from "./raw-findings-table";

type Report = DefenseFactoryResponse<"imported_findings_get">;
type RepositoryTarget = Extract<
  Report["association"]["targets"][number],
  { type: "repository" }
>;

function ineligible(
  finding: RawFindingSummary,
  reason: PrivateAssessmentIneligibility,
): SelectedPrivateFinding {
  return {
    id: finding.id,
    title: finding.title,
    eligibility: { status: "ineligible", reason },
  };
}

async function resolveSelection(
  finding: RawFindingSummary,
  expectedContextVersion: string,
): Promise<SelectedPrivateFinding> {
  const [context, report] = await Promise.all([
    securityClient.request({ operation: "finding_import_context_get" }),
    securityClient.request({
      operation: "imported_findings_get",
      parameters: { path: { imported_finding_id: finding.id } },
    }),
  ]);
  if (
    !context.can_read ||
    context.context_version !== expectedContextVersion ||
    report.id !== finding.id ||
    report.version !== finding.version
  )
    return ineligible(finding, "selection-changed");

  const targets = report.association.targets.filter(
    (target): target is RepositoryTarget => target.type === "repository",
  );
  if (targets.length !== 1)
    return ineligible(finding, "repository-unconfirmed");
  const target = targets[0]!;
  return privateAssessmentEligibility({
    report,
    confirmed: {
      contextVersion: context.context_version,
      observationId: report.observation.id,
      observationVersion: report.observation.version,
      associationVersion: report.association.version,
      target: {
        ...target,
        commit_sha: report.observation.evidence.code_revision ?? "",
      },
    },
  });
}

export function usePrivateBatchAssessmentExtension({
  scope,
  contextVersion,
  resetKey,
}: {
  scope: PrivateImportIdentity;
  contextVersion?: string;
  resetKey?: string | null;
}): RawFindingsExtension | undefined {
  const cloud = useCloud();
  const controller = usePrivateBatchAssessmentController({
    scope,
    resetKey,
  });
  const [loading, setLoading] = useState<ReadonlySet<string>>(new Set());
  const attempts = useRef(new Map<string, number>());
  const generation = useRef(0);
  const currentResetKey = useRef(resetKey);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (resetKey === undefined || currentResetKey.current === resetKey) return;
    currentResetKey.current = resetKey;
    generation.current++;
    setLoading(new Set());
  }, [resetKey]);

  if (cloud.privateFindingAssessmentsEnabled !== true || !contextVersion)
    return undefined;

  const toggle = (finding: RawFindingSummary, checked: boolean) => {
    const currentGeneration = generation.current;
    const attempt = (attempts.current.get(finding.id) ?? 0) + 1;
    attempts.current.set(finding.id, attempt);
    const placeholder = ineligible(finding, "repository-unconfirmed");
    controller.toggle(placeholder, checked);
    if (!checked) {
      setLoading((current) => {
        const next = new Set(current);
        next.delete(finding.id);
        return next;
      });
      return;
    }
    setLoading((current) => new Set(current).add(finding.id));
    void resolveSelection(finding, contextVersion)
      .catch(() => ineligible(finding, "selection-changed"))
      .then((selection) => {
        if (
          generation.current === currentGeneration &&
          attempts.current.get(finding.id) === attempt
        )
          controller.toggle(selection, true);
      })
      .finally(() => {
        if (
          generation.current !== currentGeneration ||
          attempts.current.get(finding.id) !== attempt
        )
          return;
        setLoading((current) => {
          const next = new Set(current);
          next.delete(finding.id);
          return next;
        });
      });
  };

  return {
    selection: {
      selectedFindingIds: controller.selectedIds,
      renderCheckbox: (finding) => (
        <PrivateBatchAssessmentCheckbox
          finding={
            controller.items.find((item) => item.id === finding.id) ??
            ineligible(finding, "repository-unconfirmed")
          }
          controller={controller}
          disabled={loading.has(finding.id)}
          onCheckedChange={(checked) => toggle(finding, checked)}
        />
      ),
    },
    toolbarAction: (
      <PrivateBatchAssessmentToolbar
        controller={controller}
        selectionPending={loading.size > 0}
        onClear={() => {
          generation.current++;
          setLoading(new Set());
          controller.clear();
        }}
        onOpenAssessment={(findingId, assessmentId) => {
          const search = new URLSearchParams(location.search);
          search.set("assessment", assessmentId);
          navigate(
            {
              pathname: `/imports/${encodeURIComponent(findingId)}`,
              search: `?${search.toString()}`,
              hash: location.hash,
            },
            { state: location.state },
          );
        }}
      />
    ),
    renderProgress: (findingId) => (
      <PrivateBatchAssessmentRowProgress
        findingId={findingId}
        controller={controller}
      />
    ),
  };
}
