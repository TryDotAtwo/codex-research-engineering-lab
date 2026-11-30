import { useQuery } from "@tanstack/react-query";
import { FormattedMessage, useIntl } from "react-intl";
import { z } from "zod";

import { useCloud } from "../app-context";
import { securityClient } from "../client";
import { Report, RequestRetry } from "../ui";
import { WorkbenchLoading, WorkbenchState } from "./layout";
import { ScanOutputPreviewSkeleton } from "./scan-detail-loading";
import { ThreatModelDocuments } from "./repository-threat-models";
import {
  canPreviewInline,
  decodeInlineArtifact,
  scanOutputQueryOptions,
} from "./scan-workflow-output";

// The retained document follows codex-security/schemas/scan-manifest.schema.json.
// Validate the artifact at this boundary; it is not part of the API's JSON envelope.
const manifestSchema = z.object({
  scan: z.object({
    threatModel: z
      .union([
        z.object({
          format: z.literal("markdown"),
          content: z.string().refine((value) => value.trim().length > 0),
        }),
        z.object({
          summary: z.string().min(1),
          assets: z.array(z.string()).optional(),
          trustBoundaries: z.array(z.string()).optional(),
          attackerCapabilities: z.array(z.string()).optional(),
          securityObjectives: z.array(z.string()).optional(),
          assumptions: z.array(z.string()).optional(),
        }),
      ])
      .optional(),
  }),
});

export function ScanThreatModel({
  runId,
  ...props
}: {
  runId: string;
  outputId?: string;
  pending: boolean;
}) {
  const cloud = useCloud();
  const snapshot = useQuery({
    queryKey: [
      "scan-threat-model-inputs",
      cloud.accountId,
      cloud.identity?.userId,
      cloud.identity?.workspaceId,
      runId,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "scan_threat_models",
        parameters: { path: { run_id: runId } },
      }),
    refetchOnMount: "always",
    retry: false,
  });
  if (snapshot.error || (snapshot.data && snapshot.data.run_id !== runId)) {
    return (
      <WorkbenchState
        action={
          <RequestRetry
            retrying={snapshot.isFetching}
            retry={() => snapshot.refetch()}
          />
        }
      >
        The threat model inputs could not be loaded.
      </WorkbenchState>
    );
  }
  if (!snapshot.isFetchedAfterMount || !snapshot.data) {
    return (
      <WorkbenchLoading label="Loading threat model inputs…">
        <ScanOutputPreviewSkeleton />
      </WorkbenchLoading>
    );
  }
  // An empty captured collection is authoritative. Only an absent snapshot
  // falls back to the model recorded in an older run's generated output.
  if (snapshot.data.models === null) {
    return <RecordedThreatModel runId={runId} {...props} />;
  }
  if (!snapshot.data.models.length) {
    return (
      <WorkbenchState>
        <FormattedMessage
          id="defenseFactory.scanThreatModel.noSavedModels"
          defaultMessage="This scan didn’t include a saved repository threat model."
          description="Empty state when the scan’s saved list of repository threat model inputs is empty."
        />
      </WorkbenchState>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-token-text-secondary text-sm">
        <FormattedMessage
          id="defenseFactory.scanThreatModel.savedModels"
          defaultMessage="These are the repository threat models saved for this scan. Later edits don’t change the versions shown here. The scan reads applicable SECURITY.md files separately from the scanned revision."
          description="Introduction to the saved repository threat models on the scan details page."
        />
      </p>
      <ThreatModelDocuments models={snapshot.data.models} />
    </div>
  );
}

function RecordedThreatModel({
  runId,
  outputId,
  pending,
}: {
  runId: string;
  outputId?: string;
  pending: boolean;
}) {
  const cloud = useCloud();
  const intl = useIntl();
  const outputOptions = scanOutputQueryOptions(cloud, runId, outputId ?? "");
  const output = useQuery(outputOptions);
  const matchesRun =
    output.data?.workflow_run_id === runId &&
    output.data.output_id === outputId;
  const supportedContract =
    output.data?.output_type === "codex-security.completed_scan_bundle" ||
    output.data?.output_type === "codex-security.cli_completed_scan_bundle";
  const manifests = output.data?.value.artifacts.filter(
    (artifact) => artifact.artifact_kind === "scan_manifest",
  );
  const artifact = manifests?.length === 1 ? manifests[0] : undefined;
  const canReadManifest = Boolean(
    output.isFetchedAfterMount &&
      !output.error &&
      matchesRun &&
      supportedContract &&
      artifact &&
      canPreviewInline(artifact),
  );
  const model = useQuery({
    queryKey: [
      "scan-threat-model",
      cloud.accountId,
      cloud.identity?.userId,
      runId,
      outputId,
      artifact?.artifact_id,
    ],
    queryFn: async () => {
      if (!artifact || !outputId)
        throw new Error("Scan manifest is unavailable");
      const file = await securityClient.request({
        operation: "workflow_artifact",
        parameters: {
          path: {
            run_id: runId,
            output_id: outputId,
            artifact_id: artifact.artifact_id,
          },
        },
      });
      if (!("base64" in file))
        throw new Error("Scan manifest cannot be previewed");
      return (
        manifestSchema.parse(JSON.parse(decodeInlineArtifact(artifact, file)))
          .scan.threatModel ?? null
      );
    },
    enabled: canReadManifest,
    staleTime: Infinity,
    refetchOnMount: "always",
    retry: false,
  });

  if (!outputId) {
    return (
      <WorkbenchState>
        {pending ? (
          <FormattedMessage
            id="defenseFactory.scanThreatModel.pending"
            defaultMessage="The scan has not recorded a threat model yet."
            description="Status in a repository scan's Threat model panel while the scan has not saved its output yet. No placeholders."
          />
        ) : (
          <MissingThreatModel />
        )}
      </WorkbenchState>
    );
  }
  if (
    !outputOptions.enabled ||
    output.error ||
    (output.data && !matchesRun) ||
    (manifests && manifests.length > 1) ||
    (artifact && !canPreviewInline(artifact)) ||
    (canReadManifest && model.error)
  ) {
    return (
      <WorkbenchState
        action={
          outputOptions.enabled ? (
            <RequestRetry
              retrying={output.isFetching || model.isFetching}
              retry={() =>
                canReadManifest && model.error
                  ? model.refetch()
                  : output.refetch()
              }
            />
          ) : undefined
        }
      >
        <FormattedMessage
          id="defenseFactory.scanThreatModel.unavailable"
          defaultMessage="The threat model could not be loaded."
          description="Error in a repository scan's Threat model panel when its saved manifest cannot be read or safely interpreted. The adjacent Retry control retries loading, not running the scan. No placeholders."
        />
      </WorkbenchState>
    );
  }
  if (
    !output.isFetchedAfterMount ||
    (canReadManifest && !model.isFetchedAfterMount)
  ) {
    return (
      <WorkbenchLoading
        label={
          <FormattedMessage
            id="defenseFactory.scanThreatModel.loading"
            defaultMessage="Loading threat model…"
            description="Loading status in a repository scan's Threat model panel while its authorized saved output is retrieved. No placeholders."
          />
        }
      >
        <ScanOutputPreviewSkeleton />
      </WorkbenchLoading>
    );
  }
  const threatModel = canReadManifest ? model.data : null;
  if (!threatModel) {
    return (
      <WorkbenchState>
        <MissingThreatModel />
      </WorkbenchState>
    );
  }
  if ("content" in threatModel) return <Report>{threatModel.content}</Report>;

  const sections = [
    {
      label: intl.formatMessage({
        id: "defenseFactory.scanThreatModel.assets",
        defaultMessage: "Assets",
        description:
          "Heading above the assets identified in the saved threat model on a repository scan detail page. No placeholders.",
      }),
      items: threatModel.assets,
    },
    {
      label: intl.formatMessage({
        id: "defenseFactory.scanThreatModel.trustBoundaries",
        defaultMessage: "Trust boundaries",
        description:
          "Heading above the trust boundaries identified in the saved threat model on a repository scan detail page. No placeholders.",
      }),
      items: threatModel.trustBoundaries,
    },
    {
      label: intl.formatMessage({
        id: "defenseFactory.scanThreatModel.attackerCapabilities",
        defaultMessage: "Attacker capabilities",
        description:
          "Heading above the attacker's capabilities assumed by the saved threat model on a repository scan detail page. No placeholders.",
      }),
      items: threatModel.attackerCapabilities,
    },
    {
      label: intl.formatMessage({
        id: "defenseFactory.scanThreatModel.securityObjectives",
        defaultMessage: "Security objectives",
        description:
          "Heading above the security objectives identified in the saved threat model on a repository scan detail page. No placeholders.",
      }),
      items: threatModel.securityObjectives,
    },
    {
      label: intl.formatMessage({
        id: "defenseFactory.scanThreatModel.assumptions",
        defaultMessage: "Assumptions",
        description:
          "Heading above the assumptions in the saved threat model on a repository scan detail page. No placeholders.",
      }),
      items: threatModel.assumptions,
    },
  ];
  return (
    <div className="space-y-6">
      <Report>{threatModel.summary}</Report>
      {sections.map(({ label, items }) =>
        items?.length ? (
          <section key={label} className="space-y-2">
            <h2 className="font-semibold">{label}</h2>
            <ul className="list-disc space-y-1 pl-5">
              {items.map((item, index) => (
                <li key={index}>
                  <Report>{item}</Report>
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </div>
  );
}

function MissingThreatModel() {
  return (
    <FormattedMessage
      id="defenseFactory.scanThreatModel.missing"
      defaultMessage="No threat model was recorded for this scan."
      description="Empty state in a repository scan's Threat model panel when its retained output has no threat model. This does not claim that the repository lacks a current monitoring threat model. No placeholders."
    />
  );
}
