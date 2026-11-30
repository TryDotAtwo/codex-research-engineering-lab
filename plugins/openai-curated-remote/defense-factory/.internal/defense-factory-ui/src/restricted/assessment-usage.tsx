import { Info } from "@oai/ds/icons/info";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { FormattedMessage, useIntl } from "react-intl";

import type { components } from "../red-assessment-contract";
import { TokenUsageTooltip } from "../workbench/token-usage-tooltip";

export function AssessmentUsage({
  usage,
}: {
  usage: components["schemas"]["ResourceUsageResource"] | null | undefined;
}) {
  const intl = useIntl();
  const tokens = usage?.token_usage;
  if (
    tokens == null ||
    tokens.status === "unavailable" ||
    tokens.total_tokens == null
  )
    return (
      <span
        aria-label={intl.formatMessage({
          id: "defenseFactory.assessments.tokens.unavailable",
          defaultMessage: "Token usage unavailable",
          description:
            "No recorded token measurement; this does not mean zero usage.",
        })}
      >
        —
      </span>
    );
  const partial = tokens.status === "partial";
  return (
    <span className="inline-flex items-center gap-1">
      <TokenUsageTooltip tokens={tokens}>
        <button
          type="button"
          className="interactive-button rounded-sm tabular-nums underline decoration-dotted underline-offset-4"
          aria-label={intl.formatMessage(
            {
              id: "defenseFactory.assessments.tokens.breakdown",
              defaultMessage:
                "{count, number} tokens used{partial, select, true { (partial)} other {}}. Show token breakdown",
              description:
                "Accessible token breakdown button, including measurement completeness.",
            },
            { count: tokens.total_tokens, partial: String(partial) },
          )}
        >
          {intl.formatNumber(tokens.total_tokens)}
        </button>
      </TokenUsageTooltip>
      {partial && (
        <Tooltip
          contentClassName="z-20"
          content={
            <FormattedMessage
              id="defenseFactory.assessments.tokens.partialExplanation"
              defaultMessage="Some token usage could not be measured. This total may remain incomplete."
              description="Explains an incomplete assessment token measurement."
            />
          }
        >
          <button
            type="button"
            className="interactive-button rounded-sm text-token-text-secondary"
            aria-label={intl.formatMessage({
              id: "defenseFactory.assessments.tokens.partialStatus",
              defaultMessage: "Partial token usage",
              description:
                "Opens an explanation of the incomplete token measurement.",
            })}
          >
            <Info className="icon-sm" aria-hidden="true" />
          </button>
        </Tooltip>
      )}
    </span>
  );
}
