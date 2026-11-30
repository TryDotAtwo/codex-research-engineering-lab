import { Tooltip } from "@oai/ds/ui/tooltip";
import type { ComponentProps } from "react";
import { FormattedMessage, useIntl, type IntlShape } from "react-intl";

import { AppLink } from "../link";
import { ScannerProviderMark } from "../scanner-provider-mark";
import {
  findingProviderLabels,
  type FindingProvider,
} from "./finding-source-types";
import { OBSERVATION_PROVIDER } from "./messages";

type Source = "codex_cloud" | FindingProvider;

function sourceLabel(intl: IntlShape, source: Source) {
  return source === "codex_cloud"
    ? intl.formatMessage(OBSERVATION_PROVIDER)
    : findingProviderLabels[source];
}

export function ScannerSource({ source }: { source: Source }) {
  const label = sourceLabel(useIntl(), source);
  return (
    <span
      className="inline-flex min-w-0 max-w-full items-center gap-1.5"
      title={label}
    >
      <ScannerProviderMark provider={source} compact />
      <span className="min-w-0 max-w-[10cqi] truncate @max-[30rem]/df-source-table:sr-only">
        {label}
      </span>
    </span>
  );
}

const maxVisibleSources = 3;

export function ScannerSourceStack({
  sources,
  linkProps,
}: {
  sources: readonly Source[];
  linkProps: ComponentProps<typeof AppLink>;
}) {
  const intl = useIntl();
  const providers = sources.map((source) => ({
    source,
    label: sourceLabel(intl, source),
  }));
  const overflow = providers.length - maxVisibleSources;
  return (
    <Tooltip
      align="start"
      contentClassName="df-findings-source-tooltip"
      content={
        <div className="flex w-52 max-w-full flex-col gap-2 text-start">
          <span className="font-medium">
            <FormattedMessage
              id="defenseFactory.findings.sourceStack.count"
              defaultMessage="{count, plural, one {# source} other {# sources}}"
              description="Number of distinct providers visible on this finding, above the list of their names."
              values={{ count: providers.length }}
            />
          </span>
          <ul className="flex flex-col gap-1">
            {providers.map(({ source, label }) => (
              <li key={source} className="flex items-center gap-2">
                <ScannerProviderMark provider={source} compact />
                {label}
              </li>
            ))}
          </ul>
        </div>
      }
    >
      <AppLink
        {...linkProps}
        aria-label={intl.formatList(providers.map(({ label }) => label))}
        className="df-table-row-text-link df-findings-source-stack isolate inline-flex items-center rounded px-0.5 py-1 focus-visible:outline-2 focus-visible:outline-current"
      >
        {providers.slice(0, maxVisibleSources).map(({ source }) => (
          <span key={source} data-provider={source}>
            <ScannerProviderMark provider={source} compact className="size-6!" />
          </span>
        ))}
        {overflow > 0 && (
          <span
            aria-hidden="true"
            className="ms-1 shrink-0 text-[10px] leading-4 font-normal tracking-[-0.014em] text-tertiary"
          >
            {intl.formatNumber(overflow, { signDisplay: "always" })}
          </span>
        )}
      </AppLink>
    </Tooltip>
  );
}
