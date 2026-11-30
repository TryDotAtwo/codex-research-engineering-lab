import { Popover } from "@oai/ds/ui/popover";
import { Select } from "@oai/ds/ui/select";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { defineMessage, FormattedMessage, useIntl } from "react-intl";

import { getReasoningEffortLabels, modelLabels } from "./scan-model-labels";
import { WorkbenchButton } from "./workbench/controls";
import { WorkbenchDaybreakIcon, WorkbenchIcon } from "./workbench/icons";
import {
  ScanSetupFieldRow,
  ScanSetupRetryNotice,
} from "./workbench/scan-setup-layout";
import { workbenchStyles } from "./workbench/styles";
import {
  workflowFieldOptions,
  type WorkflowDefinition,
  type WorkflowSelections,
} from "./workflow-selection";

const modelAccessLabels: Record<string, string> = {
  "gpt-5.6-sol": "Daybreak Blue",
  // Rollout compatibility: older APIs can still return GPT-6 Sol.
  "gpt-6-sol": "Daybreak Blue",
  "gpt-6-astra": "Daybreak Blue",
};

const daybreakTooltip = defineMessage({
  id: "defenseFactory.plugin.model.daybreakTooltip",
  defaultMessage:
    "Daybreak uses the latest model available to you with Daybreak Blue enabled, enabling expanded cyber capabilities for defensive cybersecurity work.",
  description:
    "Tooltip explaining automatic model selection and Daybreak Blue capabilities in the New Scan panel.",
});

const modelFieldLabel = defineMessage({
  id: "defenseFactory.plugin.model",
  defaultMessage: "Model",
  description: "Model used for this scan.",
});

export function ScanAgentOptionsError({ onRetry }: { onRetry: () => void }) {
  return (
    <ScanSetupRetryNotice onRetry={onRetry}>
      <FormattedMessage
        id="defenseFactory.plugin.workflowOptionsError"
        defaultMessage="Model and reasoning options could not be loaded. Try again."
        description="Error loading the scan's available workflow settings."
      />
    </ScanSetupRetryNotice>
  );
}

export function ScanWorkflowFields({
  step,
  selection,
  disabled,
  onChange,
}: {
  step: WorkflowDefinition["steps"][number];
  selection?: WorkflowSelections[string];
  disabled?: boolean;
  onChange: (field: string, value: string) => void;
}) {
  return (
    <ScanAgentModelFields
      {...workflowFieldOptions(step, selection)}
      disabled={disabled}
      onChange={(field, value) =>
        onChange(field === "effort" ? "reasoning_effort" : field, value)
      }
    />
  );
}

export function ScanWorkflowModelPicker({
  steps,
  selections,
  disabled,
  onChange,
}: {
  steps: WorkflowDefinition["steps"];
  selections: WorkflowSelections;
  disabled: boolean;
  onChange: (stepId: string, field: string, value: string) => void;
}) {
  const intl = useIntl();
  if (!steps.length) return null;
  const label = intl.formatMessage({
    id: "defenseFactory.scan.modelPicker.label",
    defaultMessage: "Model and reasoning",
    description:
      "Footer button that opens the scan workflow's model and reasoning settings.",
  });
  const first = steps[0];
  const { models, model, effort, efforts } = workflowFieldOptions(
    first,
    selections[first.id],
  );
  const modelText = model
    ? (modelLabels[model] ?? model)
    : intl.formatMessage({
        id: "defenseFactory.plugin.selectModel",
        defaultMessage: "Select a model",
        description: "Prompt to choose a scan model.",
      });
  const effortText = effort
    ? (getReasoningEffortLabels(intl)[effort] ?? effort)
    : model && efforts
      ? intl.formatMessage({
          id: "defenseFactory.plugin.selectEffort",
          defaultMessage: "Select reasoning effort",
          description: "Prompt to choose scan reasoning effort.",
        })
      : undefined;
  const single = steps.length === 1;
  // Workflow discovery returns a fixed model for external users.
  if (single && models.length === 1) {
    const program = model && modelAccessLabels[model];
    return (
      <Tooltip content={program ? intl.formatMessage(daybreakTooltip) : null}>
        <div
          role="group"
          aria-label={label}
          tabIndex={program ? 0 : undefined}
          className="df-scan-model-trigger flex min-w-0 items-center gap-2"
        >
          {program ? <WorkbenchDaybreakIcon /> : null}
          <span className="df-scan-model-readout flex min-w-0 flex-wrap gap-x-1 leading-4">
            <span className="max-w-full [overflow-wrap:anywhere]">
              {modelText}
            </span>
            {effortText && (
              <span className="max-w-full [overflow-wrap:anywhere] text-info">
                {effortText}
              </span>
            )}
          </span>
        </div>
      </Tooltip>
    );
  }
  return (
    <Popover>
      <Popover.Trigger>
        <WorkbenchButton
          color="ghost"
          size="compact"
          radius="full"
          className="df-scan-model-trigger"
          disabled={disabled}
          aria-label={
            single
              ? intl.formatMessage(
                  {
                    id: "defenseFactory.scan.modelPicker.selection",
                    defaultMessage: "{label}, {selection}",
                    description:
                      "Accessible name of the model and reasoning picker including its current choices.",
                  },
                  {
                    label,
                    selection: [modelText, effortText]
                      .filter(Boolean)
                      .join(" "),
                  },
                )
              : label
          }
        >
          <WorkbenchDaybreakIcon />
          <span className="truncate">
            {single ? (
              modelText
            ) : (
              <>
                <span className="df-scan-model-full-label">{label}</span>
                <span className="df-scan-model-short-label">
                  <FormattedMessage {...modelFieldLabel} />
                </span>
              </>
            )}
            {single && effortText && (
              <span className="df-scan-model-effort text-info">
                {" "}
                {effortText}
              </span>
            )}
          </span>
          <WorkbenchIcon name="chevronDown" />
        </WorkbenchButton>
      </Popover.Trigger>
      <Popover.Content
        side="top"
        align="start"
        minWidth="auto"
        width={300}
        className="df-scan-model-popover"
      >
        {steps.map((step) => (
          <fieldset key={step.id} aria-label={single ? label : undefined}>
            {!single && <legend>{step.id}</legend>}
            <ScanWorkflowFields
              step={step}
              selection={selections[step.id]}
              disabled={disabled}
              onChange={(field, value) => onChange(step.id, field, value)}
            />
          </fieldset>
        ))}
      </Popover.Content>
    </Popover>
  );
}

export function ScanAgentModelFields({
  models,
  model,
  efforts,
  effort,
  recommendedEffort,
  disabled = false,
  onChange,
}: {
  models: string[];
  model?: string;
  efforts?: string[];
  effort?: string;
  recommendedEffort?: string;
  disabled?: boolean;
  onChange: (field: "model" | "effort", value: string) => void;
}) {
  const intl = useIntl();
  const effortLabels = getReasoningEffortLabels(intl);
  if (recommendedEffort && model && models.length > 1) {
    effortLabels[recommendedEffort] = intl.formatMessage(
      {
        id: "defenseFactory.plugin.scanEffortRecommended",
        defaultMessage: "{effort} (recommended)",
        description:
          "Short option label in the Codex Security Cloud scan reasoning-effort selector. Marks the recommended effort for the selected model. The effort placeholder is a translated level such as High or Extra High.",
      },
      { effort: effortLabels[recommendedEffort] ?? recommendedEffort },
    );
  }

  const fields = [
    {
      key: "model" as const,
      options: models,
      value: model,
      label: intl.formatMessage(modelFieldLabel),
      placeholder: intl.formatMessage({
        id: "defenseFactory.plugin.selectModel",
        defaultMessage: "Select a model",
        description: "Prompt to choose a scan model.",
      }),
    },
    ...(efforts
      ? [
          {
            key: "effort" as const,
            options: efforts,
            value: effort,
            label: intl.formatMessage({
              id: "defenseFactory.plugin.reasoningEffort",
              defaultMessage: "Reasoning Effort",
              description: "Reasoning effort used for this scan.",
            }),
            placeholder: intl.formatMessage({
              id: "defenseFactory.plugin.selectEffort",
              defaultMessage: "Select reasoning effort",
              description: "Prompt to choose scan reasoning effort.",
            }),
          },
        ]
      : []),
  ];
  return fields.map((field) => (
    <ScanSetupFieldRow
      key={field.key}
      label={
        <>
          {field.label}
          {field.key === "model" && field.options.length > 1 ? (
            <span className="ms-2 whitespace-nowrap text-[12px] font-normal text-token-text-tertiary">
              <FormattedMessage
                id="defenseFactory.plugin.model.internalOnly"
                defaultMessage="Internal only"
                description="Small label beside the internal-only model selector. Not shown for the fixed model used by external customers."
              />
            </span>
          ) : null}
        </>
      }
      value={
        <div className="flex min-h-10 w-full min-w-0 items-center">
          {field.key === "model" &&
          field.options.length === 1 &&
          field.value != null ? (
            <Tooltip
              content={
                modelAccessLabels[field.value]
                  ? intl.formatMessage(daybreakTooltip)
                  : null
              }
            >
              <span
                tabIndex={modelAccessLabels[field.value] ? 0 : undefined}
                className="flex w-fit max-w-full items-center gap-2 py-2"
              >
                {modelAccessLabels[field.value] ? (
                  <WorkbenchDaybreakIcon />
                ) : null}
                <span className="min-w-0">
                  {modelAccessLabels[field.value] ? (
                    <FormattedMessage
                      id="defenseFactory.plugin.model.accessLabel.mutedProgram"
                      defaultMessage="{model} <muted>({program})</muted>"
                      description="Read-only model value in the Security Cloud New Scan panel when only one model is available. Model is the model name, such as GPT-6 Sol or GPT-6 Astra; program is the access program name, Daybreak Blue. Keep both names unchanged. Daybreak is an access program, not a model. The muted tag styles the entire parenthetical in gray."
                      values={{
                        model: modelLabels[field.value] ?? field.value,
                        program: modelAccessLabels[field.value],
                        muted: (chunks) => (
                          <span className="text-token-text-tertiary">
                            {chunks}
                          </span>
                        ),
                      }}
                    />
                  ) : (
                    (modelLabels[field.value] ?? field.value)
                  )}
                </span>
              </span>
            </Tooltip>
          ) : field.key === "effort" && models.length === 1 ? (
            <span>
              {field.value
                ? (effortLabels[field.value] ?? field.value)
                : field.placeholder}
            </span>
          ) : (
            <Select
              value={field.value ?? ""}
              block
              pill={false}
              disabled={
                disabled || (field.options.length === 1 && field.value != null)
              }
              triggerClassName={workbenchStyles.selectControl}
              options={field.options.map((value) => ({
                value,
                label:
                  (field.key === "model" ? modelLabels : effortLabels)[value] ??
                  value,
              }))}
              aria-label={field.label}
              placeholder={field.placeholder}
              onChange={(option) => onChange(field.key, option.value)}
            />
          )}
        </div>
      }
    />
  ));
}
