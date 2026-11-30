import type { DefenseFactoryImportFiles } from "./native-imports";
import { useEffect, useRef, useState } from "react";
import { FormattedMessage } from "react-intl";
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
type RunResult = Extract<
  Awaited<ReturnType<NonNullable<DefenseFactoryImportFiles["listJobResults"]>>>,
  { status: "ok" }
>["page"]["data"][number];

type RunFinding = {
  id: string;
  observationId: string;
  title: string;
  version: number;
};

type Report = DefenseFactoryResponse<"imported_findings_get">;
type RepositoryTarget = Extract<
  Report["association"]["targets"][number],
  { type: "repository" }
>;

function ineligible(
  finding: RunFinding,
  reason: PrivateAssessmentIneligibility,
): SelectedPrivateFinding {
  return {
    id: finding.id,
    title: finding.title,
    eligibility: { status: "ineligible", reason },
  };
}

async function resolveSelection(
  finding: RunFinding,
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
    report.observation.id !== finding.observationId ||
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

export function ReportRunAssessment({
  scope,
  jobId,
  contextVersion,
  rows,
}: {
  scope: PrivateImportIdentity;
  jobId: string;
  contextVersion: string;
  rows: readonly RunResult[];
}) {
  const cloud = useCloud();
  if (cloud.privateFindingAssessmentsEnabled !== true || !scope.workspaceId)
    return null;
  // A batch submission is keyed by finding. Conflicting observations of the
  // same finding can still be opened individually from the run.
  const byFinding = new Map<string, RunFinding | null>();
  for (const row of rows) {
    const {
      imported_finding_id: id,
      observation_id: observationId,
      version,
    } = row;
    if (
      !id ||
      !observationId ||
      version == null ||
      row.outcome === "error" ||
      row.outcome === "unprocessed"
    )
      continue;
    const previous = byFinding.get(id);
    if (
      previous === null ||
      (previous &&
        (previous.observationId !== observationId ||
          previous.version !== version))
    ) {
      byFinding.set(id, null);
    } else {
      byFinding.set(id, {
        id,
        observationId,
        version,
        title: row.title ?? row.source_finding_id ?? id,
      });
    }
  }
  const findings = Array.from(byFinding.values()).filter(
    (finding) => finding !== null,
  );
  if (!findings.length) return null;
  return (
    <RunAssessmentSelection
      key={JSON.stringify([scope, jobId, contextVersion, findings])}
      scope={scope}
      contextVersion={contextVersion}
      findings={findings}
    />
  );
}

function RunAssessmentSelection({
  scope,
  contextVersion,
  findings,
}: {
  scope: PrivateImportIdentity;
  contextVersion: string;
  findings: RunFinding[];
}) {
  const controller = usePrivateBatchAssessmentController({ scope });
  const [loading, setLoading] = useState<ReadonlySet<string>>(new Set());
  const attempts = useRef(new Map<string, number>());
  const generation = useRef(0);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );

  const toggle = (finding: RunFinding, checked: boolean) => {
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

  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium">
        <FormattedMessage
          id="defenseFactory.run.manualAssessment"
          defaultMessage="Manually assess findings from this run"
        />
      </summary>
      <ul className="my-3 flex flex-col gap-2">
        {findings.map((finding) => (
          <li key={finding.id} className="flex flex-wrap items-center gap-2">
            <PrivateBatchAssessmentCheckbox
              finding={
                controller.items.find((item) => item.id === finding.id) ??
                ineligible(finding, "repository-unconfirmed")
              }
              controller={controller}
              disabled={loading.has(finding.id)}
              onCheckedChange={(checked) => toggle(finding, checked)}
            />
            <span className="min-w-0 break-words">{finding.title}</span>
            <PrivateBatchAssessmentRowProgress
              findingId={finding.id}
              controller={controller}
            />
          </li>
        ))}
      </ul>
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
    </details>
  );
}
