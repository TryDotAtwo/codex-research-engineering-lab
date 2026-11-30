import type { ComponentProps } from "react";
import { useIntl } from "react-intl";

import { ScannerProviderMark } from "../scanner-provider-mark";

export type FindingSourceIdentity = {
  id: string;
  name: string;
  provider?: ComponentProps<typeof ScannerProviderMark>["provider"] | null;
};

export function FindingSourceIcon({
  sources,
}: {
  sources: readonly FindingSourceIdentity[];
}) {
  const intl = useIntl();
  if (sources.length === 0) return null;
  const names = sources.map((source) => source.name).join(", ");
  return (
    <span
      role="img"
      aria-label={intl.formatMessage(
        sources.length === 1
          ? {
              id: "codexSecurity.findings.sourceIcon.single",
              defaultMessage: "Source: {names}",
              description:
                "Accessible name for the icon identifying the service or scanner that reported a security finding.",
            }
          : {
              id: "codexSecurity.findings.sourceIcon.multiple",
              defaultMessage: "Sources: {names}",
              description:
                "Accessible name for stacked icons identifying every service or scanner that reported a security finding.",
            },
        { names },
      )}
      className="inline-flex shrink-0 -space-x-1"
    >
      {sources.map((source) => (
        <span
          key={source.id}
          aria-hidden="true"
          title={source.name}
          className="inline-flex"
        >
          {source.provider ? (
            <ScannerProviderMark provider={source.provider} compact />
          ) : (
            <span className="inline-flex size-5 items-center justify-center rounded border border-token-border-light bg-surface text-[10px] font-semibold uppercase text-secondary">
              {source.name.trim().charAt(0)}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}
