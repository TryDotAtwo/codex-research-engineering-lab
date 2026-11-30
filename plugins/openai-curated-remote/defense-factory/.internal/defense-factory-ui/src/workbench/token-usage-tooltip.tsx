import { ArrowCurvedRightXs } from "@oai/ds/icons/arrow-curved-right-xs";
import { Tooltip } from "@oai/ds/ui/tooltip";
import clsx from "clsx";
import { Fragment, type ReactElement, type ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

const labels = defineMessages({
  input: {
    id: "codexSecurity.workbench.scans.tokens.input",
    defaultMessage: "Input",
    description:
      "Label for input tokens, including cached input, in the scan token breakdown.",
  },
  cached: {
    id: "codexSecurity.workbench.scans.tokens.cachedSubset",
    defaultMessage: "Cached",
    description:
      "Label for the cached subset of input tokens in the scan token breakdown.",
  },
  cachedDescription: {
    id: "codexSecurity.workbench.scans.tokens.cachedSubsetDescription",
    defaultMessage: " (included in input)",
    description:
      "Screen-reader-only explanation following Cached: this count is a subset of input tokens, not an additional count.",
  },
  output: {
    id: "codexSecurity.workbench.scans.tokens.output",
    defaultMessage: "Output",
    description:
      "Label for output tokens, including reasoning, in the scan token breakdown.",
  },
  reasoning: {
    id: "codexSecurity.tokens.reasoningSubset",
    defaultMessage: "Reasoning",
    description:
      "Label for the reasoning subset of output tokens in a token breakdown.",
  },
  reasoningDescription: {
    id: "codexSecurity.tokens.reasoningSubsetDescription",
    defaultMessage: " (included in output)",
    description:
      "Screen-reader-only explanation following Reasoning: this count is a subset of output tokens, not an additional count.",
  },
});

type TokenCounts = {
  input_tokens: number | null;
  cached_input_tokens: number | null;
  output_tokens: number | null;
  reasoning_output_tokens?: number | null;
};

export function TokenUsageTooltip({
  tokens,
  children,
  footer,
}: {
  tokens: TokenCounts;
  children: ReactElement;
  footer?: ReactNode;
}) {
  const intl = useIntl();
  const rows = [
    { label: labels.input, value: tokens.input_tokens, subset: undefined },
    {
      label: labels.cached,
      value: tokens.cached_input_tokens,
      subset: labels.cachedDescription,
    },
    { label: labels.output, value: tokens.output_tokens, subset: undefined },
    ...(tokens.reasoning_output_tokens !== undefined
      ? [
          {
            label: labels.reasoning,
            value: tokens.reasoning_output_tokens,
            subset: labels.reasoningDescription,
          },
        ]
      : []),
  ];
  return (
    <Tooltip
      contentClassName="z-20"
      content={
        <div className="max-w-xs text-start">
          <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
            {rows.map(({ label, value, subset }) => (
              <Fragment key={label.id}>
                <dt
                  className={clsx(
                    "text-token-text-secondary",
                    subset && "flex items-center gap-1",
                  )}
                >
                  {subset && (
                    <ArrowCurvedRightXs
                      aria-hidden="true"
                      className="size-4 shrink-0"
                    />
                  )}
                  <FormattedMessage {...label} />
                  {subset && (
                    <span className="sr-only">
                      <FormattedMessage {...subset} />
                    </span>
                  )}
                </dt>
                <dd
                  className={clsx(
                    "text-end tabular-nums",
                    subset && "text-token-text-secondary",
                  )}
                >
                  {value == null ? "—" : intl.formatNumber(value)}
                </dd>
              </Fragment>
            ))}
          </dl>
          {footer != null && (
            <div className="mt-3 border-t border-token-border-default pt-3">
              {footer}
            </div>
          )}
        </div>
      }
    >
      {children}
    </Tooltip>
  );
}
