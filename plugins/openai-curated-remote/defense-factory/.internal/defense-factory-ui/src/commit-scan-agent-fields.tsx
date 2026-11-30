import { useState } from "react";

import { useCloud } from "./app-context";
import {
  ScanWorkflowModelPicker,
  ScanWorkflowFields,
  ScanAgentOptionsError,
} from "./scan-agent-model-fields";
import { useScanWorkflowDefinition } from "./use-scan-workflow-definition";
import {
  retainWorkflowSelections,
  type WorkflowSelections,
} from "./workflow-selection";

export function CommitScanAgentFields({
  disabled = false,
  inFooter = false,
}: {
  disabled?: boolean;
  inFooter?: boolean;
}) {
  const cloud = useCloud();
  if (cloud.commitScanModelSelectionEnabled !== true) return null;
  const scope = JSON.stringify([
    cloud.accountId,
    cloud.identity?.workspaceId,
    cloud.identity?.userId,
  ]);
  return (
    <CommitScanAgentOptions
      key={scope}
      disabled={disabled}
      inFooter={inFooter}
    />
  );
}

function CommitScanAgentOptions({
  disabled,
  inFooter,
}: {
  disabled: boolean;
  inFooter: boolean;
}) {
  const options = useScanWorkflowDefinition(true, "cron");
  const [selection, setSelection] = useState<WorkflowSelections[string]>({});
  const [previousDefinition, setPreviousDefinition] = useState(options.data);
  if (options.data !== previousDefinition) {
    setPreviousDefinition(options.data);
    setSelection(
      options.data
        ? (retainWorkflowSelections(options.data, {
            "security-scan": selection,
          })["security-scan"] ?? {})
        : {},
    );
  }
  if (options.isError)
    return <ScanAgentOptionsError onRetry={() => options.refetch()} />;
  if (!options.data) return null;
  const step = options.data.steps.find((step) => step.id === "security-scan");
  if (!step) return null;
  const onChange = (field: string, value: string) =>
    setSelection((previous) => ({ ...previous, [field]: value }));
  if (!inFooter)
    return (
      <ScanWorkflowFields
        step={step}
        selection={selection}
        disabled={disabled}
        onChange={onChange}
      />
    );
  return (
    <ScanWorkflowModelPicker
      steps={[step]}
      selections={{ [step.id]: selection }}
      disabled={disabled}
      onChange={(_stepId, field, value) => onChange(field, value)}
    />
  );
}
