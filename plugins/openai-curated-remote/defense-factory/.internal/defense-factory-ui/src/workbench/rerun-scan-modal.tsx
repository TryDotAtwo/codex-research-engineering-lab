import type { components } from "@oai/aardvark-client/components";
import { Modal, useModalController } from "@oai/ds/ui/modal";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { FormattedMessage } from "react-intl";
import { useNavigate } from "react-router";

import { useCloud } from "../app-context";
import { useBillingPlanAccess } from "../billing-plan-access";
import { securityClient } from "../client";
import type { DefenseFactoryRequest } from "../contract";
import { RepositoryScopeLabel } from "../repository-path";
import {
  ScanAgentOptionsError,
  ScanAgentModelFields,
} from "../scan-agent-model-fields";
import { ScanLaunchErrorMessage } from "../scan-launch-error";
import { invalidateScanLists } from "../scan-list-queries";
import { useScanWorkflowDefinition } from "../use-scan-workflow-definition";
import {
  pathScopedWorkflowDefinition,
  workflowFieldOptions,
  workflowStepConfigs,
  type WorkflowSelections,
} from "../workflow-selection";
import { WorkbenchButton as Button } from "./controls";
import { WorkbenchState } from "./layout";
import type { WorkflowRun } from "./scans-model";

type RunDetail = components["schemas"]["WorkflowRunResponse"];
type RerunnableRun = RunDetail & {
  rerun_settings: NonNullable<RunDetail["rerun_settings"]>;
};
type RerunProps = {
  workflow: RerunnableRun;
  repositoryName: string;
  canEditEnvironment: boolean;
};

export function canRerunRepositoryScan(run: WorkflowRun): run is RerunnableRun {
  return (
    run.workflow_id === "codex-security.security-scan" &&
    "rerun_settings" in run &&
    run.rerun_settings != null &&
    !!run.repo_id &&
    !!run.environment_id &&
    (!run.scope || run.scope.paths.length > 0)
  );
}

export function RerunScanButton({
  children,
  compact = false,
  ...props
}: RerunProps & { children?: ReactNode; compact?: boolean }) {
  const { canStartScan } = useBillingPlanAccess();
  const attempt = useRef<{ request: string; key: string } | null>(null);

  // Reopening the dialog after a lost response must retry the same paid launch.
  function launchKey(request: string) {
    if (request !== attempt.current?.request) {
      attempt.current = { request, key: crypto.randomUUID() };
    }
    return attempt.current.key;
  }

  return (
    <Modal>
      <Modal.Trigger>
        <Button
          className="df-scan-rerun"
          size={compact ? "compact" : "toolbar"}
          radius={compact ? "full" : "default"}
          disabled={!canStartScan}
        >
          {children ?? (
            <FormattedMessage
              id="codexSecurity.workbench.scans.detail.rerun.open"
              defaultMessage="Rerun Scan"
              description="Button on repository scan details that opens a dialog to review the model and reasoning effort before starting another scan."
            />
          )}
        </Button>
      </Modal.Trigger>
      <Modal.Content portalClassName="df-modal-portal" maxWidth={440}>
        <RerunScanForm
          {...props}
          canStartScan={canStartScan}
          launchKey={launchKey}
        />
      </Modal.Content>
    </Modal>
  );
}

function RerunScanForm({
  workflow,
  repositoryName,
  canEditEnvironment,
  canStartScan,
  launchKey,
}: RerunProps & {
  canStartScan: boolean;
  launchKey: (request: string) => string;
}) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const options = useScanWorkflowDefinition(
    canStartScan,
    "demand",
    workflow.workflow_id,
  );
  const [selections, setSelections] = useState<WorkflowSelections>(() =>
    Object.fromEntries(
      workflow.rerun_settings.steps.map((step) => [
        step.step_id,
        {
          model: step.model ?? undefined,
          reasoning_effort: step.reasoning_effort ?? undefined,
        },
      ]),
    ),
  );
  const definition = workflow.scope
    ? pathScopedWorkflowDefinition(options.data)
    : options.data;
  const scopeSupported = !workflow.scope || !!definition?.supports_path_scope;
  const fields = definition?.steps.map((step) => ({
    id: step.id,
    ...workflowFieldOptions(step, selections[step.id], "promptIfUnavailable"),
  }));
  const choicesReady = fields?.every(
    ({ model, efforts, effort }) => model && (!efforts || effort),
  );
  const steps =
    choicesReady && scopeSupported && !options.isError
      ? workflowStepConfigs(definition, selections)
      : null;
  const launch = useMutation({
    mutationFn: (
      requestBody: DefenseFactoryRequest<"workflow_launch">["requestBody"],
    ) => securityClient.request({ operation: "workflow_launch", requestBody }),
    onSuccess: (run) => {
      void invalidateScanLists(cache, cloud);
      close();
      void navigate(`/runs/${encodeURIComponent(run.run_id)}`);
    },
  });
  const { close } = useModalController({
    onRequestClose: () => (launch.isPending ? "deny" : "allow"),
  });

  function submit() {
    if (!steps || !canStartScan || launch.isPending) return;
    const { environment_config_id } = workflow.rerun_settings;
    const body = {
      workflow_id: workflow.workflow_id,
      repo_id: workflow.repo_id,
      repo_connector_id: workflow.repo_connector_id,
      environment_id: workflow.environment_id,
      // For shared scans, resolve the caller's own environment configuration.
      ...(workflow.is_owner && environment_config_id
        ? { environment_config_id }
        : {}),
      ...(workflow.scope ? { scope: workflow.scope } : {}),
      steps,
    };
    const request = JSON.stringify([
      cloud.accountId,
      cloud.identity?.workspaceId,
      cloud.identity?.userId,
      body,
    ]);
    launch.mutate({ ...body, idempotency_key: launchKey(request) });
  }

  return (
    <>
      <Modal.Body>
        <Modal.Title>
          <FormattedMessage
            id="codexSecurity.workbench.scans.detail.rerun.repository.title"
            defaultMessage="Rerun repository scan"
            description="Title of the dialog for starting another security scan of the same repository and paths."
          />
        </Modal.Title>
        <Modal.Description>
          <FormattedMessage
            id="codexSecurity.workbench.scans.detail.rerun.repository.description"
            defaultMessage="Scan the latest commit on the default branch of {repository}."
            description="Explains which revision the repository rerun will use. The repository placeholder is the owner and repository name, such as acme/service."
            values={{
              repository: (
                <strong className="break-words font-medium">
                  {repositoryName}
                </strong>
              ),
            }}
          />
        </Modal.Description>
        {workflow.scope && (
          <p className="mt-2 break-words text-sm text-token-text-secondary">
            <RepositoryScopeLabel paths={workflow.scope.paths} />
          </p>
        )}
        <div className="df-scan-modal mt-4 space-y-4">
          {options.isError ? (
            <ScanAgentOptionsError onRetry={() => void options.refetch()} />
          ) : !definition ? (
            <WorkbenchState loading variant="inline" />
          ) : !scopeSupported ? (
            <WorkbenchState tone="danger" variant="inline">
              <FormattedMessage
                id="codexSecurity.workbench.scans.detail.rerun.repository.scopeUnavailable"
                defaultMessage="The selected paths can no longer be scanned."
                description="Error in the repository rerun dialog when the workflow no longer supports scanning the original paths."
              />
            </WorkbenchState>
          ) : (
            fields?.map(({ id, ...options }) => (
              <fieldset key={id} className="min-w-0 space-y-3">
                {fields.length > 1 && <legend>{id}</legend>}
                <ScanAgentModelFields
                  {...options}
                  disabled={launch.isPending}
                  onChange={(field, value) => {
                    launch.reset();
                    setSelections((previous) => ({
                      ...previous,
                      [id]: {
                        ...previous[id],
                        [field === "effort" ? "reasoning_effort" : field]:
                          value,
                      },
                    }));
                  }}
                />
              </fieldset>
            ))
          )}
          {launch.isError && (
            <WorkbenchState tone="danger" variant="inline">
              <ScanLaunchErrorMessage
                error={launch.error}
                canEditEnvironment={canEditEnvironment}
              />
            </WorkbenchState>
          )}
        </div>
      </Modal.Body>
      <Modal.Footer>
        <Button
          color="outlineSurface"
          disabled={launch.isPending}
          onClick={close}
        >
          <FormattedMessage
            id="codexSecurity.workbench.scans.detail.rerun.dismiss"
            defaultMessage="Cancel"
            description="Secondary button in the scan rerun dialog. Dismisses the dialog without starting a scan."
          />
        </Button>
        <Button
          disabled={!steps || !canStartScan}
          loading={launch.isPending}
          onClick={submit}
        >
          <FormattedMessage
            id="codexSecurity.workbench.scans.detail.rerun.submit"
            defaultMessage="Rerun scan"
            description="Primary action in the scan rerun dialog. Starts a new scan with the selected model and reasoning effort."
          />
        </Button>
      </Modal.Footer>
    </>
  );
}
