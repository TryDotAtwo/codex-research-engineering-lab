import type { DefenseFactoryRequest, DefenseFactoryResponse } from "./contract";

export type WorkflowDefinition = DefenseFactoryResponse<"workflow_definition">;
export type WorkflowSelections = Record<
  string,
  Record<string, string | undefined>
>;
type Variable = NonNullable<
  WorkflowDefinition["steps"][number]["variables"]
>[string];
type WorkflowSteps = NonNullable<
  DefenseFactoryRequest<"workflow_launch">["requestBody"]["steps"]
>;

export function workflowOptions(value: string | string[]): string[] {
  return typeof value === "string" ? [value] : value;
}

export function pathScopedWorkflowDefinition(
  definition: WorkflowDefinition | undefined,
): WorkflowDefinition | undefined {
  if (!definition) return undefined;
  const allowed = definition.path_scope_reasoning_efforts ?? [];
  return {
    ...definition,
    steps: definition.steps.map((step) => {
      if (step.agent) {
        return {
          ...step,
          agent: {
            ...step.agent,
            ...(step.agent.reasoning
              ? {
                  reasoning: {
                    effort: workflowOptions(step.agent.reasoning.effort).filter(
                      (effort) => allowed.includes(effort),
                    ),
                  },
                }
              : {}),
          },
        };
      }
      const reasoning = step.variables?.reasoning_effort;
      return reasoning?.choices
        ? {
            ...step,
            variables: {
              ...step.variables,
              reasoning_effort: {
                ...reasoning,
                choices: reasoning.choices.filter((effort) =>
                  allowed.includes(effort),
                ),
              },
            },
          }
        : step;
    }),
  };
}

export function selectedWorkflowOption(
  options: string[],
  selected: string | undefined,
): string | undefined {
  if (options.length === 1) return options[0];
  return selected != null && options.includes(selected) ? selected : undefined;
}

export function defaultWorkflowEffort(
  model: string | undefined,
  options: string[],
): string | undefined {
  // Rollout compatibility: UI and API deploy separately, so older APIs can
  // still return GPT-6 Sol and need its xhigh default.
  const recommended =
    model === "gpt-5.6-sol" || model === "gpt-6-sol"
      ? "xhigh"
      : model === "gpt-6-astra"
        ? "high"
        : undefined;
  return recommended != null && options.includes(recommended)
    ? recommended
    : undefined;
}

export function selectedWorkflowVariable(
  declaration: Variable,
  selected: string | undefined,
): string | undefined {
  if (
    selected !== undefined &&
    (!declaration.choices || declaration.choices.includes(selected))
  )
    return selected;
  if (declaration.default != null) return declaration.default;
  return declaration.choices?.length === 1 ? declaration.choices[0] : undefined;
}

export function workflowFieldOptions(
  step: WorkflowDefinition["steps"][number],
  selection?: WorkflowSelections[string],
  modelPolicy: "default" | "promptIfUnavailable" = "default",
) {
  const { agent, variables } = step;
  const models = agent
    ? workflowOptions(agent.model)
    : (variables?.model?.choices ?? []);
  // The API filters models by eligibility and preserves the workflow's order.
  const resolvedModel = agent
    ? selectedWorkflowOption(models, selection?.model ?? models[0])
    : variables?.model
      ? selectedWorkflowVariable(
          variables.model,
          selection?.model ?? variables.model.default ?? models[0],
        )
      : undefined;
  // Reruns require confirmation before replacing a model that is no longer available.
  const model =
    modelPolicy === "promptIfUnavailable" &&
    selection?.model &&
    !models.includes(selection.model)
      ? undefined
      : resolvedModel;
  const efforts = agent?.reasoning
    ? workflowOptions(agent.reasoning.effort)
    : (variables?.reasoning_effort?.choices ?? []);
  const recommendedEffort = defaultWorkflowEffort(model, efforts);
  const selectedEffort = selection?.reasoning_effort ?? recommendedEffort;
  const effort = agent
    ? selectedWorkflowOption(efforts, selectedEffort)
    : variables?.reasoning_effort
      ? selectedWorkflowVariable(variables.reasoning_effort, selectedEffort)
      : undefined;
  return {
    models,
    model,
    efforts: efforts.length ? efforts : undefined,
    effort,
    recommendedEffort,
  };
}

export function retainWorkflowSelections(
  definition: WorkflowDefinition,
  selections: WorkflowSelections,
): WorkflowSelections {
  return Object.fromEntries(
    definition.steps.map((step) => {
      const previous = selections[step.id];
      if (step.shell != null) {
        return [
          step.id,
          Object.fromEntries(
            Object.entries(step.variables ?? {}).map(([name, declaration]) => [
              name,
              previous?.[name] !== undefined &&
              (!declaration.choices ||
                declaration.choices.includes(previous[name]))
                ? previous[name]
                : undefined,
            ]),
          ),
        ];
      }
      if (!step.agent) return [step.id, {}];
      const models = workflowOptions(step.agent.model);
      const efforts = step.agent.reasoning
        ? workflowOptions(step.agent.reasoning.effort)
        : [];
      return [
        step.id,
        {
          model:
            models.length > 1 && models.includes(previous?.model ?? "")
              ? previous?.model
              : undefined,
          reasoning_effort:
            efforts.length > 1 &&
            efforts.includes(previous?.reasoning_effort ?? "")
              ? previous?.reasoning_effort
              : undefined,
        },
      ];
    }),
  );
}

export function workflowStepConfigs(
  definition: WorkflowDefinition | undefined,
  selections: WorkflowSelections,
): WorkflowSteps | null {
  if (!definition?.steps.length) return null;
  const steps: WorkflowSteps = {};
  for (const step of [...definition.steps].sort((a, b) =>
    a.id.localeCompare(b.id),
  )) {
    const selected = selections[step.id];
    const { model, effort } = workflowFieldOptions(step, selected);
    if (step.shell != null) {
      const variables: Record<string, string> = {};
      for (const [name, declaration] of Object.entries(step.variables ?? {})) {
        // Repository scope has a separate typed input; admission seals it into
        // the CLI's internal paths variable after validating the request.
        if (
          name === "paths" &&
          definition.id === "codex-security.security-scan"
        )
          continue;
        const value =
          name === "model"
            ? model
            : name === "reasoning_effort"
              ? effort
              : selectedWorkflowVariable(declaration, selected?.[name]);
        if (value === undefined) return null;
        variables[name] = value;
      }
      steps[step.id] = { variables };
      continue;
    }
    if (!step.agent) return null;
    if (model == null) return null;
    if (step.agent.reasoning && effort == null) return null;
    steps[step.id] = {
      agent: { model, ...(effort != null ? { reasoning: { effort } } : {}) },
    };
  }
  return steps;
}
