import type { IntlShape } from "react-intl";

export const modelLabels: Record<string, string> = {
  // Preserve the pre-refactor display label for legacy workflow definitions.
  "gpt-daybreak-blue-latest": "Daybreak",
  "gpt-6.1-terra": "GPT-6.1 Terra",
  "gpt-5.2": "GPT-5.2",
  "gpt-5.3": "GPT-5.3",
  "gpt-5.5": "GPT-5.5",
  "gpt-5.6-terra": "GPT-5.6 Terra",
  "gpt-5.6-luna": "GPT-5.6 Luna",
  "gpt-6-astra": "GPT-6 Astra",
  "gpt-5.6-sol": "GPT-5.6 Sol",
  // Rollout compatibility: older APIs can still return GPT-6 Sol.
  "gpt-6-sol": "GPT-6 Sol",
};

export function getReasoningEffortLabels(
  intl: IntlShape,
): Record<string, string> {
  return {
    none: intl.formatMessage({
      id: "defenseFactory.plugin.scanEffortNone",
      defaultMessage: "None",
      description: "Reasoning effort recorded for a scan.",
    }),
    minimal: intl.formatMessage({
      id: "defenseFactory.plugin.scanEffortMinimal",
      defaultMessage: "Minimal",
      description: "Reasoning effort recorded for a scan.",
    }),
    low: intl.formatMessage({
      id: "defenseFactory.plugin.scanEffortLow",
      defaultMessage: "Low",
      description: "Reasoning effort recorded for a scan.",
    }),
    medium: intl.formatMessage({
      id: "defenseFactory.plugin.scanEffortMedium",
      defaultMessage: "Medium",
      description: "Medium reasoning effort option.",
    }),
    high: intl.formatMessage({
      id: "defenseFactory.plugin.scanEffortHigh",
      defaultMessage: "High",
      description: "High reasoning effort option.",
    }),
    xhigh: intl.formatMessage({
      id: "defenseFactory.plugin.scanEffortXHigh",
      defaultMessage: "Extra High",
      description: "Extra high reasoning effort option.",
    }),
    max: intl.formatMessage({
      id: "defenseFactory.plugin.scanEffortMax",
      defaultMessage: "Max",
      description:
        "Short option label in the Codex Security Cloud scan reasoning-effort selector. Selects maximum reasoning effort, above Extra High.",
    }),
  };
}
